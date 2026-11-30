//! The world simulation: circular arena, the Core at the center, plan-driven
//! waves (019 D1: budgeted squads arranged at the boundary from
//! `data/game`), projectiles, towers, economy.
//!
//! Pure over plain structs — no spacetime types. The tick reducer hydrates a
//! `SimState` from the table rows, steps one tick, and writes back; the
//! scorecard harness drives the same `step` headlessly for thousands of ticks.

use crate::content::{CarrierPick, Content, ProfileTag, WeaponFamily};
use crate::geom::{ARENA_RADIUS, CORE_RADIUS, dist};
use crate::language::compile::compile;
use crate::language::interpret::{Runtime, tick_runtime};
use crate::language::types::{
    CompiledProgram, DecisionAnswer, DecisionRequest, Host, WorldReader, sanitize, wrap,
};
use rand_chacha::ChaCha12Rng;
use rand_core::{RngCore, SeedableRng};
use std::collections::HashMap;

// ---- tuning table (002 D8/D9: baselines, tuned by the pinned scorecard) ----

/// Fixed-rate tick: 50 ms (20 Hz).
pub const TICK_MS: u64 = 50;
/// Ticks per second (the squad member delays are authored in seconds).
pub const TICKS_PER_SEC: u32 = (1000 / TICK_MS) as u32;
/// Core health; a depleted Core restarts the wave.
pub const HEALTH_MAX: f64 = 100.0;
/// A wall gap between ticks longer than this many seconds is a pause (a
/// sprite pause resumed): the resumed tick steps the sim once — never
/// catch-up — and `world.pause_skips` counts it. The plan's wave-relative
/// ticks advance by the one simulated tick, never by the gap (019 D1).
pub const PAUSE_GAP_SECS: u64 = 5;

/// Elapsed run ticks (019 D5/P5.1): the simulated ticks since the run
/// started. Pauses are excluded by construction — the tick counter advances
/// only on simulated ticks (the gap guard steps one tick per resume), so
/// no wall-clock subtraction ever enters the read.
pub fn run_elapsed(run_start_tick: u64, tick_no: u64) -> u64 {
    tick_no.saturating_sub(run_start_tick)
}

/// Placement cost: rises with the tower count already placed (019 R28:
/// the data's base × exponent^n).
pub fn place_cost(existing: usize) -> f64 {
    place_cost_from(&Content::shared().economy, existing)
}
/// The pure placement rule over an economy record — the seam the tests
/// drive with edited data.
pub(crate) fn place_cost_from(economy: &crate::content::Economy, existing: usize) -> f64 {
    economy.placement_base as f64 * (economy.placement_exponent as f64).powi(existing as i32)
}

/// Boot resource: covers two placements at wave 1 costs (019 R28: the
/// data's wallet start).
pub fn boot_resource() -> f64 {
    Content::shared().economy.wallet_start as f64
}
/// Where the boot tower stands: east of the Core, 200 from it. The
/// walked approach to this point bottoms out at the leak ring — worst case
/// √(200² + 65.6²) ≈ 265.5 on the far-side bearings — so a 300-range
/// aimed weapon covers the whole rim from here; the cone's 236 does not.
pub const BOOT_TOWER_POS: (f64, f64) = (200.0, 0.0);
/// The headless runs' digest salt (006 R3): production worlds hydrate the
/// per-world salt from the private `rng_secrets` row; the pure sim's
/// fixed-seam default pins one salt so headless digests stay stable.
pub const HEADLESS_DIGEST_SALT: [u8; 32] = [0; 32];

// ---- the wave plan (019 D1) — hidden scoring knobs (R6: tunable) ----

/// Per-tag hidden weights: how strongly a squad's profile tag reads the
/// typed defense profile. The profiles are public; these are not. The
/// family-specific reads top the band so the planner's answer to a family
/// is dominated by the squad built to punish it (tank column answers the
/// cone, fast answers the grenade); the shape reads (pincer, elite escort)
/// stay a step under.
const PLAN_TAG_WEIGHTS: &[(ProfileTag, f64)] = &[
    (ProfileTag::AllSwarm, 0.5),
    (ProfileTag::ShieldFront, 0.9),
    (ProfileTag::TankBack, 0.7),
    (ProfileTag::Pincer, 0.8),
    (ProfileTag::SplitArc, 0.6),
    (ProfileTag::EliteEscort, 0.8),
    (ProfileTag::TankColumn, 0.9),
    (ProfileTag::Fast, 0.9),
    (ProfileTag::Saturation, 0.6),
    (ProfileTag::Mixed, 0.5),
];
/// The top-band fraction: squads scoring within this fraction of the best
/// are tie-broken by the hidden chain, and pair candidates must both sit
/// in the band.
const PLAN_SCORE_BAND: f64 = 0.25;

// Projectiles — damage numbers ported from the prototype registry, then
// retuned for the circular arena by the pinned scorecard (002 D9): the beam
// one-shots wave-1 chasers and swarms, shells one-shot swarms and 2-shot
// chasers.
pub const BOLT_SPEED: f64 = 9.0;
pub const BOLT_DMG: f64 = 1.0;
pub const BOLT_R: f64 = 4.0;
pub const BOLT_TTL: u32 = 240;
/// The shell is the slow splash (019 D3's area denial): a long flight, a
/// tight burst, and a short fuse — the shell threatens its corridor, not
/// the whole field. Bodies outside the burst walk on, which is the read
/// the fast squad punishes.
pub const SHELL_SPEED: f64 = 4.5;
pub const SHELL_DMG: f64 = 4.0;
pub const SHELL_SPLASH: f64 = 35.0;
pub const SHELL_R: f64 = 6.0;
pub const SHELL_TTL: u32 = 100;
/// Beams one-shot wave-1 chasers and swarms, two-shot tanks.
pub const BEAM_DMG: f64 = 4.0;
/// Hitscan range 300: every enemy approach path passes within ~266 of the
/// tower (the walked approach bottoms out at the leak ring, worst case
/// √(200² + 65.6²) ≈ 265.5 on the far-side bearings), so an aimed beam can
/// engage anything from the boot position. The cone (200 + hull ≈ 236)
/// deliberately cannot: its blind hemisphere is the fold.
pub const BEAM_RANGE: f64 = 300.0;
pub const BEAM_WIDTH: f64 = 12.0;
pub const BEAM_FX_TTL: u32 = 6;

/// The wave cone (019 P4.3's delivered shape): short range — half the
/// beam's 300 — multi-hit, low per-target damage. One shot damages every
/// body in its arc; a body needs as many passes as it has hit points, and
/// it only spends the arc-crossing chords inside that range, so packs
/// (2–3 points) die to two passes while armor (9) outwalks the cone — the
/// fold the planner's tank column punishes.
pub const WAVE_RANGE: f64 = 200.0;
/// Per-target damage of one cone shot: a swarm dies to two passes, a
/// chaser to three, a tank soaks nine.
pub const WAVE_DMG: f64 = 1.0;
/// The cone's full arc in degrees, centered on the firing heading.
pub const WAVE_ARC_DEG: f64 = 70.0;

/// The enclosing-circle radius of an authored hitbox path: the farthest
/// M/L/A endpoint from the path origin (the shield's arc bulge stays inside
/// its chord's circle in these hulls, so endpoints price them all).
pub fn hitbox_radius(path: &str) -> f64 {
    let mut max = 0.0f64;
    let mut coords: Vec<f64> = Vec::new();
    let mut skip = 0usize; // an A command's rx ry rot laf sf before its endpoint
    let mut token = String::new();
    for c in path.chars().chain(std::iter::once(' ')) {
        if c.is_ascii_alphabetic() {
            token.clear();
            skip = if c == 'A' { 5 } else { 0 };
        } else if c.is_whitespace() || c == ',' {
            if !token.is_empty() {
                let v: f64 = token.parse().unwrap_or(0.0);
                token.clear();
                if skip > 0 {
                    skip -= 1;
                } else {
                    coords.push(v);
                    if coords.len() == 2 {
                        max = max.max((coords[0] * coords[0] + coords[1] * coords[1]).sqrt());
                        coords.clear();
                    }
                }
            }
        } else {
            token.push(c);
        }
    }
    max
}

/// A squad member's authored delay in seconds → whole ticks.
fn member_delay_ticks(delay: f64) -> u32 {
    (delay * TICKS_PER_SEC as f64).round() as u32
}

/// A squad member's world position: the formation offset (x lateral, y
/// depth toward the Core; the formation is authored across x ∈ [55, 245],
/// centered on 150) placed at the spawn's rim bearing — the plan's radians,
/// passed through as drawn (019 D1: the boundary arranges squads around
/// the rim).
pub(crate) fn formation_position(bearing: f64, mx: f64, my: f64) -> (f64, f64) {
    let (c, s) = (bearing.cos(), bearing.sin());
    let (fx, fy) = (-c, -s); // forward: toward the Core
    let (rx, ry) = (s, -c); // right: the formation's lateral axis
    let (ox, oy) = (mx - 150.0, my);
    let x = bearing.cos() * ARENA_RADIUS + rx * ox + fx * oy;
    let y = bearing.sin() * ARENA_RADIUS + ry * ox + fy * oy;
    (x, y)
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Enemy {
    pub id: u64,
    /// The authored record (014 D2: data, not code) — hp/speed snapshots ride
    /// the fields below, but the live reads (leak, bounty, tags, the front
    /// arc) go through the record. The constructor binds every id to a
    /// record, so the ref cannot dangle: an unknown enemy id refuses at
    /// load, it never defaults.
    pub record: &'static crate::content::Enemy,
    pub x: f64,
    pub y: f64,
    pub hp: f64,
    pub r: f64,
    pub speed: f64,
    /// The wave this enemy spawned in (M2): the client prices max HP from
    /// it, so render-time rings never lie about a boundary-crossing enemy.
    pub spawn_wave: u32,
    /// Elite spawn (006 D2): the boundary announced only the wave's elite
    /// flag — this row is where the elite's stats first become public.
    pub elite: bool,
    /// The boss pool index this body carries (027 D9/R35): a carrier is a
    /// regular enemy carrying one pool entry; its armour, resist and tint
    /// resolve from the entry and the spawn wave. None on a plain body.
    pub boss: Option<u8>,
    /// The last tower that hit this body, this tick (027 R27): the kill
    /// credit goes to the killing blow's tower. Transient — hydrated 0,
    /// consumed within the tick that kills.
    pub last_hit_by: u32,
}

impl Enemy {
    /// The damage one hit of `family` at `dmg` lands on this body (027
    /// D9/R21): a carrier's armour subtracts flat and its resist reduces
    /// the named family's damage by its percentage — magnitudes read the
    /// pool curve at the carrier's tier. A plain body passes the hit
    /// through untouched.
    pub fn applied_damage(&self, family: WeaponFamily, dmg: f64) -> f64 {
        let Some(boss) = self.boss else { return dmg };
        let content = Content::shared();
        let entry = &content.bosses[boss as usize];
        let tier = content.boss_tier(self.spawn_wave);
        let mut d = (dmg - entry.armour(tier)).max(0.0);
        if entry.family == Some(family) {
            d *= 1.0 - entry.resist_pct(tier) / 100.0;
        }
        d
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProjKind {
    Bolt,
    Shell,
}

impl ProjKind {
    pub fn as_str(self) -> &'static str {
        match self {
            ProjKind::Bolt => "bolt",
            ProjKind::Shell => "shell",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Projectile {
    pub id: u64,
    pub kind: ProjKind,
    /// The tower that fired it (027 R27): impact kills and damage credit
    /// this tower's counters (and its owner's contribution).
    pub tower: u32,
    pub x: f64,
    pub y: f64,
    pub vx: f64,
    pub vy: f64,
    pub dmg: f64,
    pub splash: f64,
    pub r: f64,
    pub ttl: u32,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Beam {
    pub id: u64,
    /// The firing tower (cosmetics read it; gameplay does not).
    pub tower: u32,
    pub x1: f64,
    pub y1: f64,
    pub x2: f64,
    pub y2: f64,
    pub ttl: u32,
}

/// A player tower: its interpreter runtime plus its id, its owner and its
/// attributed counters. Position, heading, frame, latch and target mode
/// all live inside the runtime.
#[derive(Debug, Clone)]
pub struct TowerUnit {
    pub id: u32,
    /// The owning player's id (027 D3/R12); headless worlds run tower 0.
    pub owner: u32,
    /// Kills and damage this tower landed this run (027 R27), hydrated
    /// from the row and written back through `write_runtime`.
    pub kills: u32,
    pub damage: f64,
    pub rt: Runtime,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SimConfig {
    /// Plan-driven wave progression. The live sim and the scorecard run the
    /// same planner (019 P4.7) over the same whole-squad roster; scorecard
    /// runs only keep the Core alive (`health_enabled: false`) so
    /// 3000-tick runs stay comparable.
    pub waves_enabled: bool,
    /// Depleted health restarts the wave (scorecard runs disable this to
    /// keep 3000-tick runs comparable, like the prototype's lives-free sim).
    pub health_enabled: bool,
}

impl SimConfig {
    /// The live defaults: the wave is planned at the boundary from the
    /// records (019 D1) over the whole squad roster.
    pub fn live() -> Self {
        SimConfig { waves_enabled: true, health_enabled: true }
    }

    /// The scorecard preset: live planner over the whole roster, immortal
    /// Core so 3000-tick runs stay comparable.
    pub fn scorecard() -> Self {
        SimConfig { waves_enabled: true, health_enabled: false }
    }
}

// ---- the wave plan (019 D1: the wave is arranged at the boundary) ----

/// The typed defense profile (027 R24): the wave AI reads the defense's
/// shape from public state — one profile per player. The threshold
/// features (`tower_count`, `peak_energy`, `families`, `node_types`,
/// `tower_cap`) read that player's own towers and cap; `leaks`, `kills`
/// and `health` are the board's shared reads. Never a feed or program
/// handle, and never the aiming policy (016 D9: `target_mode` is not a
/// feature).
#[derive(Debug, Clone, Default, PartialEq)]
pub struct DefenseProfile {
    pub tower_count: u32,
    /// The distinct weapon families wired into any tower's
    /// `flow.fire` / `value.lead`, in catalog order.
    pub families: Vec<WeaponFamily>,
    /// The player's own draw sum: every live draw plus every staged
    /// reservation on the player's towers.
    pub peak_energy: f64,
    pub tower_cap: u32,
    /// Leaks this run; kills this wave (the recent-read the profile
    /// carries until P5's feed rows refine it).
    pub leaks: u32,
    pub kills: u32,
    pub health: f64,
    /// The distinct node type keys across every loaded program, sorted.
    pub node_types: Vec<String>,
}

/// One planned spawn of the wave: which squad, on which slot, at which
/// wave-relative tick, and at which rim bearing (019 D1).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct PlannedSpawn {
    /// Wave-relative tick the squad fires on (a pause advances the sim one
    /// tick, never this — the gap guard stops resetting the wave window).
    pub tick: u32,
    /// The slot this spawn spends; the slot refills X ticks later.
    pub slot: u32,
    /// Index into the content's squad list.
    pub squad: usize,
    /// Rim bearing in radians, drawn from the nonce-seeded chain.
    pub bearing: f64,
}

/// One wave's full arrangement, planned when the previous field cleared
/// (or the wave restarted). Hidden until each spawn fires.
#[derive(Debug, Clone, PartialEq)]
pub struct WavePlan {
    pub wave: u32,
    /// The tick this plan was made on (the boundary); the plan's
    /// wave-relative ticks count from it.
    pub started_at: u64,
    /// Seeds the tie-breaks, the pair and the bearings; lives in the
    /// private plan row.
    pub nonce: u64,
    pub spawns: Vec<PlannedSpawn>,
    /// The boss flag — the enabling datum (027 D9/R35): true on the boss
    /// cadence. The plan row mirrors it; the modifier itself never rides
    /// the plan (R19: it appears only when the carrier is on the field).
    pub boss: bool,
    /// The wave's carriers (027 D9): flat member slots with their pool
    /// indices, picked by the nonce (R30: a re-plan re-rolls them).
    pub carriers: Vec<CarrierPick>,
    /// How many of the ordered spawns have fired (a prefix — spawns fire in
    /// tick order).
    pub fired: u32,
    /// The spawn-cap health multiplier: 1 until the plan hits the spawn
    /// cap, then the leftover budget buys health instead of bodies.
    pub hp_scale: f64,
}

impl WavePlan {
    /// The wave-relative tick by which every member of every planned squad
    /// has walked in (019 R25): the last spawn tick + 1 (the fire tick) +
    /// that squad's max member delay. A fired spawn is not a delivered
    /// squad — the clear waits for this tick too.
    pub fn last_arrival(&self) -> u32 {
        let content = Content::shared();
        self.spawns
            .iter()
            .map(|s| {
                let squad = &content.squads[s.squad];
                let max_delay = squad
                    .members
                    .iter()
                    .map(|m| member_delay_ticks(m.delay))
                    .max()
                    .unwrap_or(0);
                s.tick + 1 + max_delay
            })
            .max()
            .unwrap_or(0)
    }
}

/// One hidden profile-tag weight: how strongly the tag's feature read
/// lifts a squad's selection score (019 D1: the profiles are public, the
/// scoring is not). The features consume the whole profile set (027 R24):
/// a tag punishes when ANY player's profile triggers it — one narrow
/// program inside a wide board still draws its punish squads — so no
/// field is dead and no single tag stack runs the band away.
fn tag_multiplier(tag: ProfileTag, profiles: &[DefenseProfile]) -> f64 {
    let weight = PLAN_TAG_WEIGHTS
        .iter()
        .find(|(t, _)| *t == tag)
        .map(|(_, w)| *w)
        .unwrap_or(0.0);
    let feature = profiles.iter().any(|profile| {
        let beam = profile.families.contains(&WeaponFamily::Beam);
        let grenade = profile.families.contains(&WeaponFamily::Grenade);
        match tag {
            // punishes single-target fire, and bites a leaky field
            ProfileTag::AllSwarm => !grenade || profile.leaks > 0,
            // punishes a beam-only program
            ProfileTag::ShieldFront | ProfileTag::TankBack => beam,
            // punish one static firing arc, or a narrow program vocabulary
            ProfileTag::Pincer => profile.tower_count <= 1,
            ProfileTag::SplitArc => {
                profile.tower_count <= 1 || profile.node_types.len() < 4
            }
            // punishes a defense with no burst, a thin draw, or a wounded Core
            ProfileTag::EliteEscort => {
                !grenade || profile.peak_energy < 12.0 || profile.health <= 50.0
            }
            // punishes a short-range cone, or a defense committed to its cap
            ProfileTag::TankColumn => {
                profile.families.contains(&WeaponFamily::Wave)
                    || profile.tower_cap <= profile.tower_count + 1
            }
            // punishes a slow splash
            ProfileTag::Fast => grenade,
            // punishes a mixed defense's split attention
            ProfileTag::Saturation => profile.tower_count >= 2,
            // punishes a single-family answer, or an unproven defense
            ProfileTag::Mixed => profile.families.len() <= 1 || profile.kills == 0,
        }
    });
    if feature {
        weight
    } else {
        0.0
    }
}

/// A squad's selection score at the boundary: the authored base score
/// lifted by the tag matches against the players' defense profiles. The
/// lift saturates at one — the tags never more than double a squad — so a
/// maxed beam-only kit cannot run the 25% band down to one squad (019
/// R29/C2). Crate-visible: the profile tests read it directly.
pub(crate) fn squad_score(squad: &crate::content::Squad, profiles: &[DefenseProfile]) -> f64 {
    let lift: f64 = squad.profile.iter().map(|t| tag_multiplier(*t, profiles)).sum();
    squad.score as f64 * (1.0 + lift.min(1.0))
}

/// Plan one wave (019 D1). Deterministic given the defense profile and the
/// nonce: the multiset is selected greedily by score within the budget P
/// (top-band ties break on the nonce-seeded chain), ordered cheapest-first,
/// then scheduled onto the slots — slot `s` first ready ⌊s·X/S⌋ after the
/// boundary and every X after a fire, one spawn per tick — with the single
/// score-paired fold: one spawn delayed onto the next spawn's tick, which
/// shifts that slot's clock by the delay. Leftover budget is lost.
/// `candidates` indexes the content's squad list: the pool the planner
/// selects from. Live worlds and the scorecard field the whole roster.
pub fn plan_for(
    wave: u32,
    candidates: &[usize],
    profiles: &[DefenseProfile],
    nonce: u64,
) -> WavePlan {
    plan_for_with_sectors(wave, candidates, profiles, nonce, &[])
}

/// The planner with the board's sector threat: spawns are drawn toward the
/// sectors with the least tower strength. `plan_for` keeps the uniform
/// drawing the scorecard and the language tests use.
pub fn plan_for_with_sectors(
    wave: u32,
    candidates: &[usize],
    profiles: &[DefenseProfile],
    nonce: u64,
    sectors: &[f64],
) -> WavePlan {
    let content = Content::shared();
    let (budget, slots) = content.wave_params(wave);
    let x = content.cooldown_ticks();
    let mut rng = ChaCha12Rng::from_seed(expand_key_u64(nonce));

    // 1. Select the multiset: repeatedly take a top-band squad that fits
    //    the remaining budget, until nothing fits.
    let squads = &content.squads;
    let cheapest = candidates
        .iter()
        .map(|i| squads[*i].cost)
        .min()
        .expect("at least one candidate squad");
    let scores: Vec<f64> = candidates.iter().map(|i| squad_score(&squads[*i], profiles)).collect();
    let mut chosen: Vec<usize> = Vec::new();
    let mut remaining = budget;
    let spawn_cap = content.waves.spawn_cap.max(1) as usize;
    while remaining >= cheapest && chosen.len() < spawn_cap {
        let mut available: Vec<usize> =
            (0..candidates.len()).filter(|i| squads[candidates[*i]].cost <= remaining).collect();
        available.sort_by(|a, b| scores[*b].total_cmp(&scores[*a]).then(a.cmp(b)));
        let top = scores[available[0]];
        let band: Vec<usize> = available
            .iter()
            .copied()
            .filter(|i| scores[*i] >= top * (1.0 - PLAN_SCORE_BAND))
            .collect();
        let pick = band[(draw01(&mut rng) * band.len() as f64) as usize % band.len()];
        chosen.push(candidates[pick]);
        remaining -= squads[candidates[pick]].cost;
    }

    // 2. Cheapest-first fire order (stable within a cost — selection order).
    chosen.sort_by_key(|i| squads[*i].cost);

    // 3. Schedule onto the slots: the earliest-ready slot takes each spawn;
    //    slot s first readies ⌊s·X/S⌋ after the boundary and X after every
    //    fire; collisions bump to the next free tick, so the lane fires at
    //    most one spawn per tick.
    let mut slot_next: Vec<u32> = (0..slots)
        .map(|s| ((s as u64 * x as u64) / slots as u64) as u32)
        .collect();
    let mut used: std::collections::BTreeSet<u32> = std::collections::BTreeSet::new();
    let mut spawns: Vec<PlannedSpawn> = chosen
        .iter()
        .map(|&si| {
            let slot = (0..slots as usize).min_by_key(|s| slot_next[*s]).unwrap() as u32;
            let mut tick = slot_next[slot as usize];
            while used.contains(&tick) {
                tick += 1;
            }
            used.insert(tick);
            slot_next[slot as usize] = tick + x;
            PlannedSpawn {
                tick,
                slot,
                squad: si,
                bearing: biased_bearing(&mut rng, sectors),
            }
        })
        .collect();

    // 4. The pair (019 D1): at most one, emergent — two consecutive
    //    top-band spawns on different slots fold onto one tick. The earlier
    //    spawn delays onto the next spawn's tick and that slot's clock
    //    (every later fire on it) shifts by the delay. The refit re-places
    //    every spawn at its shifted tick, floored by its slot's X-gap and
    //    bumped off taken ticks, so the constraints survive the fold.
    //    `score_of` maps a spawn's content squad index back through the
    //    candidate pool the scores are indexed by.
    let top_score = scores.iter().cloned().fold(f64::NEG_INFINITY, f64::max);
    let band_floor = top_score * (1.0 - PLAN_SCORE_BAND);
    let score_of = |squad: usize| -> f64 {
        candidates
            .iter()
            .position(|i| *i == squad)
            .map(|p| scores[p])
            .unwrap_or(f64::NEG_INFINITY)
    };
    let pair_options: Vec<usize> = (0..spawns.len().saturating_sub(1))
        .filter(|i| {
            let (a, b) = (spawns[*i], spawns[*i + 1]);
            a.slot != b.slot && score_of(a.squad) >= band_floor && score_of(b.squad) >= band_floor
        })
        .collect();
    let picked = pair_options
        .get((draw01(&mut rng) * pair_options.len() as f64) as usize)
        .copied();
    if let Some(i) = picked {
        let delay = spawns[i + 1].tick - spawns[i].tick;
        let slot = spawns[i].slot;
        let pair_tick = spawns[i + 1].tick;
        // Desired ticks: the folded pair and the shifted slot clock.
        let desired: Vec<u32> = spawns
            .iter()
            .enumerate()
            .map(|(j, s)| match j {
                _ if j == i => s.tick + delay,
                _ if j > i && s.slot == slot => s.tick + delay,
                _ => s.tick,
            })
            .collect();
        // Refit in desired order: per-slot X-gap floor, one spawn per tick
        // (the pair's tick is the one sanctioned exception).
        spawns.sort_by_key(|s| s.tick);
        let order: Vec<usize> = {
            let mut idx: Vec<usize> = (0..spawns.len()).collect();
            idx.sort_by_key(|&j| desired[j]);
            idx
        };
        let mut slot_ready: Vec<u32> = (0..slots)
            .map(|s| ((s as u64 * x as u64) / slots as u64) as u32)
            .collect();
        let mut resolved: Vec<u32> = vec![0; spawns.len()];
        let mut taken: std::collections::BTreeSet<u32> = std::collections::BTreeSet::new();
        for j in order {
            let s = spawns[j].slot as usize;
            let mut tick = desired[j].max(slot_ready[s]);
            let pair_member = j == i || j == i + 1;
            while taken.contains(&tick) && !(pair_member && tick == pair_tick) {
                tick += 1;
            }
            taken.insert(tick);
            slot_ready[s] = tick.saturating_add(x);
            resolved[j] = tick;
        }
        for (j, spawn) in spawns.iter_mut().enumerate() {
            spawn.tick = resolved[j];
        }
        // Fire order = tick order (the pair keeps its plan order).
        spawns.sort_by_key(|s| s.tick);
    }

    // 5. The boss round (027 D9/R21/R30): on the cadence the same nonce
    //    picks the carriers — flat member slots across the fire order,
    //    each carrying one pool entry. The picks are a pure function of
    //    the wave and the nonce, so a death's re-plan (a fresh nonce)
    //    re-rolls carriers and modifiers. Capped by the count rule (data:
    //    one carrier at the first boss wave, one more every carrier step,
    //    capped at the manifest cap and the plan's slot count) and at the
    //    wave's member slots.
    let mut carriers: Vec<CarrierPick> = Vec::new();
    let count = content.carrier_count(wave, slots) as usize;
    if count > 0 {
        let mut member_slots: Vec<u32> = Vec::new();
        let mut walked: u32 = 0;
        for spawn in &spawns {
            for j in 0..content.squads[spawn.squad].members.len() as u32 {
                member_slots.push(walked + j);
            }
            walked += content.squads[spawn.squad].members.len() as u32;
        }
        let pool = content.bosses.len();
        for _ in 0..count.min(member_slots.len()) {
            let at = (draw01(&mut rng) * member_slots.len() as f64) as usize % member_slots.len();
            let member = member_slots.swap_remove(at);
            let boss = (draw01(&mut rng) * pool as f64) as usize % pool;
            carriers.push(CarrierPick { member, boss: boss as u8 });
        }
        carriers.sort_by_key(|c| c.member);
    }

    // Bodies have a ceiling (the planner's spawn cap). Past it the budget
    // buys health: the leftover is the wave's pressure, so a defense that
    // outlasts volume still meets a harder wall.
    let spent: u32 = chosen.iter().map(|i| squads[*i].cost).sum();
    let capped = chosen.len() >= spawn_cap;
    let unspent = budget.saturating_sub(spent) as f64;
    let hp_scale = if capped {
        (1.0 + unspent * content.waves.hp_per_unspent_point)
            .min(content.waves.max_hp_scale.max(1.0))
    } else {
        1.0
    };

    WavePlan {
        wave,
        started_at: 0,
        nonce,
        spawns,
        boss: content.is_boss_wave(wave),
        carriers,
        fired: 0,
        hp_scale,
    }
}

/// Draw a bearing toward the weakest sector. `sectors` is the board's
/// tower strength by equal angular slice; an empty board draws uniformly.
/// One chain draw names the sector and the position inside it, so the
/// plan's hidden stream stays one draw per spawn.
fn biased_bearing(rng: &mut ChaCha12Rng, sectors: &[f64]) -> f64 {
    let u = draw01(rng);
    if sectors.is_empty() {
        return u * std::f64::consts::TAU;
    }
    let weights: Vec<f64> = sectors.iter().map(|s| 1.0 / (1.0 + s.max(0.0))).collect();
    let total: f64 = weights.iter().sum();
    if !(total > 0.0) {
        return u * std::f64::consts::TAU;
    }
    let target = u * total;
    let mut acc = 0.0;
    for (i, weight) in weights.iter().enumerate() {
        acc += weight;
        if target <= acc || i == weights.len() - 1 {
            let inside = if *weight > 0.0 {
                ((target - (acc - weight)) / weight).clamp(0.0, 1.0)
            } else {
                u
            };
            let span = std::f64::consts::TAU / weights.len() as f64;
            return (i as f64 + inside) * span;
        }
    }
    u * std::f64::consts::TAU
}

#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Stats {
    pub kills: u32,
    pub leaks: u32,
    /// Health lost to leaks (the tick reducer posts it on the feed's
    /// leak row; the reducer hydrates Stats fresh each tick, so live worlds
    /// read this tick's damage).
    pub leak_damage: f64,
    pub shots: u32,
    pub hits: u32,
    pub first_kill_tick: Option<u64>,
}

#[derive(Debug, Clone)]
pub struct SimState {
    pub config: SimConfig,
    pub tick_no: u64,
    pub health: f64,
    /// The kill-reward rate in force (027 R28): the run's stored rate,
    /// hydrated from the world row; headless worlds run 1.0. The payout
    /// and ceiling paths read only this field.
    pub rate: f64,
    /// The players' purses (027 D6), hydrated from the roster rows —
    /// board state, not actors (D3): credits, the per-wave paid counter
    /// and the tower cap the planner's profile reads. Headless worlds run
    /// one purse at id 0. Death restarts and clears reset `wave_paid`
    /// (R16); kills pay every purse at the rate (D6).
    pub players: Vec<SimPlayer>,
    pub wave: u32,
    pub highest_wave: u32,
    /// The hidden stream's generator (006 D1): keyed ChaCha12, hydrated from
    /// the private `rng_secrets` row. Draws advance it; the reducer snapshots
    /// 32 fresh bytes after the tick as the next tick's seed. `step()` parks
    /// it out of the field (`None`) for the tower loop, so a draw spelled
    /// `self.rng` there panics instead of silently reading a placeholder
    /// stream.
    pub rng: Option<ChaCha12Rng>,
    /// The current wave's plan (019 D1). `None` until the first live tick
    /// plans it (the chain must be unparked).
    pub plan: Option<WavePlan>,
    /// The plan changed this tick (planned, re-planned on death, or
    /// advanced at the boundary): the reducer upserts the private row.
    pub plan_dirty: bool,
    /// Set on a death re-plan: the fired-spawn rows of THIS wave retire
    /// with the dead attempt.
    pub plan_retired_wave: Option<u32>,
    pub next_id: u64,
    pub next_tower_id: u32,
    /// Wave restarts on depleted health this run (R12 observability).
    pub restarts: u64,
    /// Lifetime kills across every wave this run (M1 measurement surface).
    pub kills_lifetime: u64,
    /// Lifetime leaks across every run this world has hosted (019 R29):
    /// the persistent counter the defense profile reads — a tick-local or
    /// wave-local read would price the planner on noise. Mirrored on the
    /// world row.
    pub leaks_lifetime: u32,
    /// Kills in the current wave only; resets when the wave number changes
    /// or a wave restarts (M1).
    pub wave_kills: u32,
    /// The oracle queue (006 P4c): answers hydrated from unconsumed
    /// `decide_answers` rows ahead of the step (reducer calls arrive
    /// outside the tick), keyed by digest; the digests frames consumed
    /// this step (the reducer marks those rows consumed during its
    /// writes); requests captured this step (dedup + insert); fallback
    /// answers drawn on timeout (public rows, degraded raised).
    pub decide_answers: HashMap<String, DecisionAnswer>,
    pub decide_consumed: Vec<String>,
    pub decide_pends: Vec<DecisionRequest>,
    pub decide_fallbacks: Vec<(String, DecisionAnswer)>,
    /// The per-world digest salt (006 R3): production worlds hydrate it
    /// from the private `rng_secrets` row; the headless default is the
    /// fixed constant below. Decide digests are keyed with it through the
    /// tower readers.
    pub digest_salt: [u8; 32],
    /// Set by any fallback draw this run; cleared only by a `jev`-sourced
    /// answer landing (D4's degradation contract). The tick writes it back
    /// to `worlds.oracle_degraded`.
    pub oracle_degraded: bool,
    pub towers: Vec<TowerUnit>,
    pub enemies: Vec<Enemy>,
    pub projectiles: Vec<Projectile>,
    pub beams: Vec<Beam>,
    pub stats: Stats,
    /// The run's delivered squads in walk-in order (019 D1's measurement
    /// surface): one entry per spawn whose members entered the field. The
    /// scorecard's composition column reads it; live worlds read the
    /// public `wave_spawns` rows instead. An outbox: hydrated empty, never
    /// carried across ticks by the reducer.
    pub squad_spawns: Vec<String>,
}

/// One player's purse as the sim reads it (027 D6): board state, not an
/// actor — the payout loop credits every purse at the rate, the ceiling
/// caps on each purse's own counter (R16), and the planner's profile
/// reads the tower cap. Hydrated from the roster rows; written back on
/// change.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SimPlayer {
    pub id: u32,
    pub credits: f64,
    pub wave_paid: f64,
    pub tower_cap: u32,
}

impl SimState {
    /// A fresh world with its boot tower. An unparseable program idles the
    /// tower (and records the refusal) instead of panicking.
    ///
    /// The fixed-seed seam (006 D7): tests inject fixed 32-byte keys through
    /// it; production seeds come from the private `rng_secrets` row.
    pub fn new(config: SimConfig, key: [u8; 32], program_json: &str) -> Self {
        let mut state = SimState {
            config,
            tick_no: 0,
            health: HEALTH_MAX,
            // Headless worlds run one purse at rate 1.0 (the solo roster's
            // read): kills pay it, `value.resource` reads it, the ceiling
            // caps it (027 D6/R25/R28).
            rate: 1.0,
            players: vec![SimPlayer {
                id: 0,
                credits: boot_resource(),
                wave_paid: 0.0,
                tower_cap: Content::shared().tower_cap_base,
            }],
            wave: 1,
            highest_wave: 1,
            rng: Some(ChaCha12Rng::from_seed(key)),
            plan: None,
            plan_dirty: false,
            plan_retired_wave: None,
            next_id: 1,
            next_tower_id: 1,
            restarts: 0,
            kills_lifetime: 0,
            leaks_lifetime: 0,
            wave_kills: 0,
            decide_answers: HashMap::new(),
            decide_consumed: Vec::new(),
            decide_pends: Vec::new(),
            decide_fallbacks: Vec::new(),
            digest_salt: HEADLESS_DIGEST_SALT,
            oracle_degraded: false,
            towers: Vec::new(),
            enemies: Vec::new(),
            projectiles: Vec::new(),
            beams: Vec::new(),
            stats: Stats::default(),
            squad_spawns: Vec::new(),
        };
        let (x, y) = BOOT_TOWER_POS;
        let (mut rt, error) = compile_or_idle(program_json, x, y);
        rt.error = error;
        rt.tower_id = state.next_tower_id;
        state.towers.push(TowerUnit { id: state.next_tower_id, owner: 0, kills: 0, damage: 0.0, rt });
        state.next_tower_id += 1;
        state
    }

    pub fn add_tower(&mut self, x: f64, y: f64, program_json: &str) {
        let (mut rt, error) = compile_or_idle(program_json, x, y);
        rt.error = error;
        rt.tower_id = self.next_tower_id;
        self.towers.push(TowerUnit {
            id: self.next_tower_id,
            owner: 0,
            kills: 0,
            damage: 0.0,
            rt,
        });
        self.next_tower_id += 1;
    }

    /// The typed defense profiles the wave AI reads at the boundary (027
    /// R24): one per player — that player's own tower count, wired weapon
    /// families, draw sum, cap and loaded node types — with the board's
    /// shared reads (leaks, wave kills, health) filled in. Crate-visible
    /// so the profile tests read it.
    pub(crate) fn defense_profiles(&self) -> Vec<DefenseProfile> {
        let content = Content::shared();
        let mut out: Vec<DefenseProfile> = Vec::with_capacity(self.players.len());
        for player in &self.players {
            let mut families: Vec<WeaponFamily> = Vec::new();
            let mut node_types: Vec<String> = Vec::new();
            // Peak energy is the player's own allocation (027 R24): every
            // live draw plus every staged reservation on the player's
            // towers — the same read the load gate uses, never just the
            // largest single program.
            let draw_of = |source: &str| -> f64 {
                serde_json::from_str::<crate::language::types::ProgramJson>(source)
                    .ok()
                    .map(|wire| content.program_energy_draw(&wire_to_program(wire)))
                    .unwrap_or(0.0)
            };
            let mut peak_energy = 0.0f64;
            let mut tower_count = 0u32;
            for tower in &self.towers {
                if tower.owner != player.id {
                    continue;
                }
                tower_count += 1;
                for node in tower.rt.program.nodes.values() {
                    if !node_types.iter().any(|k| k == node.key) {
                        node_types.push(node.key.to_owned());
                    }
                    // The weapon families the player wired (016 D5): a
                    // fire/lead node's weapon pin wired from a descriptor
                    // node.
                    if node.key == "flow.fire" || node.key == "value.lead" {
                        if let Some((from, _)) = node
                            .inputs
                            .get("weapon")
                            .and_then(|b| b.wire.as_ref())
                        {
                            if let Some(weapon) = tower
                                .rt
                                .program
                                .nodes
                                .get(from)
                                .map(|n| n.key)
                                .and_then(|key| content.weapon_for_descriptor(key))
                            {
                                if !families.contains(&weapon.family) {
                                    families.push(weapon.family);
                                }
                            }
                        }
                    }
                }
                // The active program's source JSON is the wire shape the
                // client pushed — converted once, priced by the one draw
                // path. The staged swap reserves its draw on top until it
                // lands.
                peak_energy += draw_of(&tower.rt.program.source);
                if let Some(pending) = &tower.rt.pending {
                    peak_energy += draw_of(&pending.source);
                }
            }
            node_types.sort();
            out.push(DefenseProfile {
                tower_count,
                families,
                peak_energy,
                tower_cap: player.tower_cap,
                leaks: self.leaks_lifetime,
                kills: self.wave_kills,
                health: self.health,
                node_types,
            });
        }
        out
    }

    /// The board's tower strength by equal angular slice. A tower's draw
    /// plus one is its weight; neighbours take half, so a flank has no
    /// free lunch between two sectors. The wave AI draws spawn bearings
    /// toward the weakest slice — a strong side gets fewer arrivals.
    pub(crate) fn defense_sectors(&self) -> Vec<f64> {
        const SECTORS: usize = 8;
        let mut out = vec![0.0f64; SECTORS];
        for tower in &self.towers {
            let angle = tower.rt.y.atan2(tower.rt.x);
            let slice = (angle.rem_euclid(std::f64::consts::TAU)
                / std::f64::consts::TAU
                * SECTORS as f64) as usize
                % SECTORS;
            let draw = program_draw(&tower.rt.program.source).unwrap_or(0.0);
            let threat = 1.0 + (draw / 10.0).max(0.0);
            out[slice] += threat;
            out[(slice + SECTORS - 1) % SECTORS] += threat * 0.5;
            out[(slice + 1) % SECTORS] += threat * 0.5;
        }
        out
    }

    /// Plan the current wave from the chain: one nonce draw, then the pure
    /// planner (019 D1). Live worlds and the scorecard field the whole
    /// roster — the planner reads one defense profile per player (027
    /// R24), not a pinned pool. Chain draws spell the unparked field, so
    /// this runs outside the tower loop only.
    fn plan_wave(&mut self) -> WavePlan {
        let nonce = self
            .rng
            .as_mut()
            .expect("chain drawn while parked — a tower-loop draw would read an agent-known stream")
            .next_u64();
        let profiles = self.defense_profiles();
        let candidates: Vec<usize> = (0..Content::shared().squads.len()).collect();
        let sectors = self.defense_sectors();
        let mut plan = plan_for_with_sectors(self.wave, &candidates, &profiles, nonce, &sectors);
        plan.started_at = self.tick_no;
        plan
    }

    /// Advance the world by one 50 ms tick.
    pub fn step(&mut self) {
        self.tick_no += 1;

        // 1. Programs run. Towers tick in id order; each tower reads the
        //    world as of its own turn and its effects land before the next
        //    tower's interpreter runs — deterministic interleaving.
        self.towers.sort_by_key(|m| m.id);
        // The generator is not Copy: park it in a plain local for the tower
        // loop — the field sits at None meanwhile, so an in-loop draw spelled
        // `self.rng` panics instead of silently reading a placeholder stream.
        let mut rng = self
            .rng
            .take()
            .expect("chain already parked — step must never reenter");
        for i in 0..self.towers.len() {
            let mut queue = SpawnQueue::default();
            {
                let SimState { towers, enemies, tick_no, players, decide_answers, decide_consumed, digest_salt, .. } = self;
                let x = towers[i].rt.x;
                let y = towers[i].rt.y;
                let heading = towers[i].rt.heading;
                let target_mode = towers[i].rt.target_mode;
                let mut reader = TowerReader {
                    enemies: &*enemies,
                    tick_no: *tick_no,
                    // `value.resource` reads the interpreting tower's
                    // owner's purse (027 R25) — the owner is board state.
                    purses: players,
                    owner: towers[i].owner,
                    x,
                    y,
                    heading,
                    target_mode,
                    rng: &mut rng,
                    answers: decide_answers,
                    consumed: decide_consumed,
                    digest_salt: *digest_salt,
                };
                tick_runtime(&mut towers[i].rt, &mut reader, &mut queue);
            }
            let tower = self.towers[i].id;
            let (x, y) = (self.towers[i].rt.x, self.towers[i].rt.y);
            self.apply_queue(tower, x, y, &queue);
            // Oracle queue drain (006 P4c): captured requests and fallback
            // answers ride the spawn queue out of the interpreter; the
            // reducer turns them into rows.
            self.decide_pends.append(&mut queue.pends);
            self.decide_fallbacks.append(&mut queue.fallbacks);
            if queue.degraded {
                self.oracle_degraded = true;
            }
        }
        self.rng = Some(rng);

        // 2. Wave spawns. The boundary plan fires its due spawns; a hold
        //    (no plan, live field) fires nothing. Members place after the
        //    borrow.
        if self.config.waves_enabled {
            if self.plan.is_none() {
                // R26: a missing plan row over a live field holds — no
                // fresh plan onto a live field. It re-plans at the field's
                // clear (phase 6); an empty field plans now.
                if self.enemies.is_empty() {
                    self.plan = Some(self.plan_wave());
                    self.plan_dirty = true;
                }
            }
            // The plan in flight fires its due spawns; a hold (no plan,
            // live field) fires nothing. Members place after the borrow.
            let (pending, delivered): (Vec<(f64, String, f64, f64, Option<u8>)>, Vec<String>) = match self.plan.as_mut() {
                Some(plan) => {
                    let wave_tick = (self.tick_no - plan.started_at) as u32;
                    // Fire due spawns: the ordered prefix advances while
                    // the wave tick passed the spawn's planned tick (the
                    // pair fires both on its shared tick).
                    while plan.fired < plan.spawns.len() as u32
                        && plan.spawns[plan.fired as usize].tick < wave_tick
                    {
                        plan.fired += 1;
                    }
            // Squad members walk in on their own ticks: delay-0
            // members on the fire tick, the rest one tick per
            // authored delay — derived from the fired prefix, no
            // pending state. Each squad records once, on the tick
            // its delay-0 opener walks in (the constructor guarantees
            // one) — the run's delivered-squad composition, pushed
            // after the borrow. A member whose flat slot is a planned
            // carrier (027 D9) walks in carrying its pool entry.
            let mut out: Vec<(f64, String, f64, f64, Option<u8>)> = Vec::new();
            let mut delivered: Vec<String> = Vec::new();
            let mut walked: u32 = 0;
            for i in 0..plan.fired as usize {
                let spawn = plan.spawns[i];
                let rel = wave_tick - spawn.tick; // ≥ 1: fired on this tick or earlier
                let squad = &Content::shared().squads[spawn.squad];
                if rel == 1 {
                    delivered.push(squad.id.clone());
                }
                for (j, member) in squad.members.iter().enumerate() {
                    if member_delay_ticks(member.delay) + 1 == rel {
                        let flat = walked + j as u32;
                        let boss = plan
                            .carriers
                            .iter()
                            .find(|c| c.member == flat)
                            .map(|c| c.boss);
                        out.push((spawn.bearing, member.enemy.clone(), member.x, member.y, boss));
                    }
                }
                walked += squad.members.len() as u32;
            }
            (out, delivered)
                }
                None => (Vec::new(), Vec::new()),
            };
            for squad in delivered {
                self.squad_spawns.push(squad);
            }
            let hp_scale = self.plan.as_ref().map_or(1.0, |p| p.hp_scale);
            for (bearing, enemy, mx, my, boss) in pending {
                self.spawn_member(&enemy, bearing, mx, my, boss, hp_scale);
            }
        }

        // 3. Enemies walk toward the Core; leaks hit health.
        let mut leaked_damage = 0.0;
        let mut leaks = 0u32;
        self.enemies.retain_mut(|e| {
            let d = dist(e.x, e.y, 0.0, 0.0);
            if d <= CORE_RADIUS + e.r {
                leaked_damage += e.record.leak;
                leaks += 1;
                return false;
            }
            e.x -= e.x / d * e.speed;
            e.y -= e.y / d * e.speed;
            true
        });
        self.stats.leaks += leaks;
        self.stats.leak_damage += leaked_damage;
        self.leaks_lifetime += leaks;
        if self.config.health_enabled {
            self.health -= leaked_damage;
        }

        // 4. Projectiles.
        self.step_projectiles();

        // 5. Beam FX decay.
        for b in &mut self.beams {
            b.ttl -= 1;
        }
        self.beams.retain(|b| b.ttl > 0);

        // 6. Wave progression / restart — live worlds only. The wave ends
        //    when every planned spawn has fired, every member has arrived,
        //    and the field clears (019 R25: a fired spawn is not a
        //    delivered squad); a depleted Core re-plans the same wave
        //    with a fresh nonce (019 D1/D2).
        if self.config.waves_enabled {
            let death = self.config.health_enabled && self.health <= 0.0;
            let clear = match self.plan.as_ref() {
                Some(plan) => {
                    let all_fired = plan.fired == plan.spawns.len() as u32;
                    let wave_tick = (self.tick_no - plan.started_at) as u32;
                    all_fired && wave_tick >= plan.last_arrival() && self.enemies.is_empty()
                }
                // R26: the hold releases at the field's clear — the wave
                // plans from the emptied field.
                None => self.enemies.is_empty(),
            };
            if death {
                // D2: a death restarts the wave and nothing rolls back —
                // placements, programs and tree stay. The field clears,
                // the re-plan carries a fresh nonce; the clock keeps
                // running.
                self.restarts += 1;
                self.health = HEALTH_MAX;
                self.enemies.clear();
                self.projectiles.clear();
                self.beams.clear();
                self.wave_kills = 0; // the wave starts over — its kills do too
                // R16: the per-wave paid counters turn on a death — each
                // purse's ceiling refills for the re-attempt.
                for p in &mut self.players {
                    p.wave_paid = 0.0;
                }
                self.plan_retired_wave = Some(self.wave);
                self.plan = Some(self.plan_wave());
                self.plan_dirty = true;
            } else if clear {
                if self.plan.is_none() {
                    // R26: the held wave plans now, onto the cleared field.
                    self.plan = Some(self.plan_wave());
                    self.plan_dirty = true;
                } else {
                    // The boundary: the next wave plans now, from the field
                    // the defense actually held.
                    self.wave += 1;
                    self.highest_wave = self.highest_wave.max(self.wave);
                    self.wave_kills = 0; // M1: per-wave measurement resets on change
                    // The caps are a function of the wave, never a purchase.
                    let cap = Content::shared().tower_cap(self.wave);
                    for p in &mut self.players {
                        p.tower_cap = cap;
                    }
                    // R16: the clear turns the paid counters — the new
                    // wave's ceilings refill.
                    for p in &mut self.players {
                        p.wave_paid = 0.0;
                    }
                    self.plan = Some(self.plan_wave());
                    self.plan_dirty = true;
                }
            }
        }
    }

    /// Spawn one squad member: record stats, hitbox radius, formation
    /// offset walked in toward the Core at the spawn's rim bearing. The
    /// record lookup is a constructor-bound ref: an unknown member id is a
    /// data bug and refuses loudly, never a default archetype. A carrier
    /// (027 D9/R21) walks in carrying its pool entry: its max health is
    /// the record's scaled by the hp curve at the wave — armour and resist
    /// resolve per hit off the entry and the spawn wave.
    fn spawn_member(&mut self, enemy_id: &str, bearing: f64, mx: f64, my: f64, boss: Option<u8>, hp_scale: f64) {
        let record = Content::shared()
            .enemy(enemy_id)
            .unwrap_or_else(|| panic!("data/game: squad member {enemy_id} has no record"));
        let (x, y) = formation_position(bearing, mx, my);
        let hp = match boss {
            Some(idx) => {
                let entry = &Content::shared().bosses[idx as usize];
                record.hp
                    * entry.hp_multiplier(Content::shared().boss_tier(self.wave))
                    * hp_scale
            }
            None => record.hp * hp_scale,
        };
        self.enemies.push(Enemy {
            id: self.next_id,
            record,
            x,
            y,
            hp,
            r: hitbox_radius(&record.hitbox),
            speed: record.speed,
            spawn_wave: self.wave,
            elite: false,
            boss,
            last_hit_by: 0,
        });
        self.next_id += 1;
    }

    /// Deliver one fired weapon: the sim's implemented shapes map from the
    /// weapon id — beam hitscan, bolt straight projectile, shell splash,
    /// wave cone. A weapon id outside the implemented vocabulary is an
    /// honest no-op: the tower spent its ticks, no shot is counted.
    fn apply_queue(&mut self, tower: u32, x: f64, y: f64, queue: &SpawnQueue) {
        for (weapon, heading) in &queue.spawns {
            let rad = heading.to_radians();
            let delivered = match *weapon {
                "beam" => {
                    self.fire_beam(tower, x, y, rad);
                    true
                }
                "shell" => {
                    self.spawn_projectile(tower, x, y, rad, ProjKind::Shell);
                    true
                }
                "bolt" => {
                    self.spawn_projectile(tower, x, y, rad, ProjKind::Bolt);
                    true
                }
                "wave" => {
                    self.fire_wave(tower, x, y, rad);
                    true
                }
                _ => false,
            };
            if delivered {
                self.stats.shots += 1;
            }
        }
    }

    /// The wave cone: every body within range and inside the firing arc
    /// takes the shot's damage — one shot, many hits, low per-target
    /// damage. The tracer is the client's to synthesize (no FX row); the
    /// sim records the damage and credits each body's hit.
    pub(crate) fn fire_wave(&mut self, tower: u32, x: f64, y: f64, rad: f64) {
        let dx = rad.cos();
        let dy = rad.sin();
        let cos_half = (WAVE_ARC_DEG * 0.5).to_radians().cos();
        // Descending indices: damage() removes a killed enemy, and the
        // indices below it must stay valid.
        for i in (0..self.enemies.len()).rev() {
            let e = &self.enemies[i];
            let ex = e.x - x;
            let ey = e.y - y;
            let d = (ex * ex + ey * ey).sqrt();
            if d > WAVE_RANGE + e.r {
                continue;
            }
            let along = if d < 1e-9 { 1.0 } else { (ex * dx + ey * dy) / d };
            if along < cos_half {
                continue;
            }
            self.damage(i, WAVE_DMG, WeaponFamily::Wave, tower);
        }
    }

    /// Push one projectile into the field.
    fn spawn_projectile(&mut self, tower: u32, x: f64, y: f64, rad: f64, kind: ProjKind) {
        let (speed, dmg, splash, r, ttl) = match kind {
            ProjKind::Bolt => (BOLT_SPEED, BOLT_DMG, 0.0, BOLT_R, BOLT_TTL),
            ProjKind::Shell => (SHELL_SPEED, SHELL_DMG, SHELL_SPLASH, SHELL_R, SHELL_TTL),
        };
        self.projectiles.push(Projectile {
            id: self.next_id,
            kind,
            tower,
            x,
            y,
            vx: rad.cos() * speed,
            vy: rad.sin() * speed,
            dmg,
            splash,
            r,
            ttl,
        });
        self.next_id += 1;
    }

    /// Hitscan: first enemy along the ray within range and width.
    /// Crate-visible like `fire_wave`: the sim tests fire it directly.
    pub(crate) fn fire_beam(&mut self, tower: u32, x: f64, y: f64, rad: f64) {
        let dx = rad.cos();
        let dy = rad.sin();
        let mut best: Option<usize> = None;
        let mut best_t = f64::INFINITY;
        for (i, e) in self.enemies.iter().enumerate() {
            let ex = e.x - x;
            let ey = e.y - y;
            let t = ex * dx + ey * dy;
            let perp = (ex * dy - ey * dx).abs();
            if t > 0.0 && t <= BEAM_RANGE + e.r && perp <= BEAM_WIDTH + e.r && t < best_t {
                best = Some(i);
                best_t = t;
            }
        }
        let end = match best {
            Some(i) => dist(x, y, self.enemies[i].x, self.enemies[i].y),
            None => BEAM_RANGE,
        };
        self.beams.push(Beam { id: self.next_id, tower, x1: x, y1: y, x2: x + dx * end, y2: y + dy * end, ttl: BEAM_FX_TTL });
        self.next_id += 1;
        if let Some(i) = best {
            // 019 P2.1: the authored front arc blocks beams. A body whose
            // record authors `shieldArcDeg` (the shield) blocks inside it;
            // a record without an authored arc never blocks. The shield
            // faces the Core (its approach); a beam approaching inside
            // `shieldArcDeg` splashes off — the tracer draws, no damage
            // lands, no hit is credited. Outside the arc the beam lands
            // like on any body.
            let blocked = self.enemies[i].record.shield_arc_deg.is_some()
                && {
                    let e = &self.enemies[i];
                    let arc = e.record.shield_arc();
                    let d = dist(x, y, e.x, e.y).max(1e-9);
                    // approach: from the shield toward the beam's origin
                    let (ax, ay) = ((x - e.x) / d, (y - e.y) / d);
                    // facing: from the shield toward the Core
                    let m = dist(e.x, e.y, 0.0, 0.0).max(1e-9);
                    let (fx, fy) = (-e.x / m, -e.y / m);
                    let cos = (ax * fx + ay * fy).clamp(-1.0, 1.0);
                    // blocked ⟺ the approach sits within arc/2 of the facing
                    cos >= (arc * 0.5).to_radians().cos()
                };
            if !blocked {
                self.damage(i, BEAM_DMG, WeaponFamily::Beam, tower);
            }
        }
    }

    /// Apply damage of one weapon family to enemy index from a tower's
    /// shot; the carrier's modifier shapes the hit (027 D9/R21), the hit
    /// and the shaped amount credit the tower's damage counter, and kills
    /// go to the killing blow's tower. Crate-visible: the sim tests inject
    /// bodies and kill them directly.
    pub(crate) fn damage(&mut self, i: usize, dmg: f64, family: WeaponFamily, tower: u32) {
        self.stats.hits += 1;
        let landed = self.enemies[i].applied_damage(family, dmg);
        self.tower_damage(tower, landed);
        let e = &mut self.enemies[i];
        e.hp -= landed;
        e.last_hit_by = tower;
        if e.hp <= 0.0 {
            let record = e.record;
            let killer = e.last_hit_by;
            self.enemies.remove(i);
            self.credit_kill(record, Some(killer));
        }
    }

    /// Credit one tower's damage counter (027 R27). An unknown tower id
    /// (a test's unattributed hit) credits nothing.
    fn tower_damage(&mut self, tower: u32, dmg: f64) {
        if let Some(unit) = self.towers.iter_mut().find(|m| m.id == tower) {
            unit.damage += dmg;
        }
    }

    fn tower_kill(&mut self, tower: u32) {
        if let Some(unit) = self.towers.iter_mut().find(|m| m.id == tower) {
            unit.kills += 1;
        }
    }

    /// Kill bookkeeping: stats and lifetime + per-wave counters (M1), the
    /// killing tower's counter (027 R27), and the duplicated reward (027
    /// D6/R28): the record's bounty — points / 2, no wave multiplier —
    /// scaled by the stored rate into EVERY player's purse, capped by the
    /// per-wave ceiling `(budget/2) × rate` on each purse's own counter
    /// (R16 turns the counters on death and clear).
    fn credit_kill(&mut self, record: &'static crate::content::Enemy, killer: Option<u32>) {
        self.stats.kills += 1;
        self.kills_lifetime += 1;
        self.wave_kills += 1;
        if let Some(tower) = killer {
            self.tower_kill(tower);
        }
        let bounty = record.bounty;
        let ceiling = Content::shared().wave_payout_cap(self.wave) * self.rate;
        let reward = bounty * self.rate;
        for p in &mut self.players {
            let pay = reward.min((ceiling - p.wave_paid).max(0.0));
            p.wave_paid += pay;
            p.credits += pay;
        }
        if self.stats.first_kill_tick.is_none() {
            self.stats.first_kill_tick = Some(self.tick_no);
        }
    }

    fn step_projectiles(&mut self) {
        let projectiles = std::mem::take(&mut self.projectiles);
        let mut survivors: Vec<Projectile> = Vec::with_capacity(projectiles.len());
        for mut p in projectiles {
            p.x += p.vx;
            p.y += p.vy;
            p.ttl -= 1;
            let out_of_arena = p.x * p.x + p.y * p.y > (ARENA_RADIUS + 40.0) * (ARENA_RADIUS + 40.0);
            if p.ttl == 0 || out_of_arena {
                continue;
            }
            // First enemy (in id-ordered storage) within contact radius.
            let hit = self
                .enemies
                .iter()
                .position(|e| dist(e.x, e.y, p.x, p.y) <= e.r + p.r);
            let Some(hit) = hit else {
                survivors.push(p);
                continue;
            };
            if p.splash > 0.0 {
                // Splash: damage every enemy within the radius; dead ones
                // drain after the pass. Highest index first so removals keep
                // the other indices valid. Every hit credits the firing
                // tower's damage counter — the carrier-shaped amount (027
                // D9/R21) — and the kill goes to the last blow that landed
                // (the drain reads `last_hit_by`).
                let mut dead: Vec<(usize, f64)> = Vec::new();
                for (i, e) in self.enemies.iter().enumerate() {
                    if dist(e.x, e.y, p.x, p.y) <= p.splash + e.r {
                        dead.push((i, e.applied_damage(WeaponFamily::Grenade, p.dmg)));
                    }
                }
                for (i, landed) in dead.into_iter().rev() {
                    self.stats.hits += 1;
                    self.tower_damage(p.tower, landed);
                    self.enemies[i].hp -= landed;
                    self.enemies[i].last_hit_by = p.tower;
                }
                self.drain_dead();
            } else {
                // The straight shot: bolt is the bullet family, shell the
                // grenade family (027 D9's resist axis).
                let family = match p.kind {
                    ProjKind::Bolt => WeaponFamily::Bullet,
                    ProjKind::Shell => WeaponFamily::Grenade,
                };
                self.damage(hit, p.dmg, family, p.tower);
            }
        }
        self.projectiles = survivors;
    }

    /// Remove dead enemies (in index order), crediting kills and purses;
    /// the kill goes to the tower that landed the killing blow.
    fn drain_dead(&mut self) {
        let mut i = 0;
        while i < self.enemies.len() {
            if self.enemies[i].hp <= 0.0 {
                let record = self.enemies[i].record;
                let killer = self.enemies[i].last_hit_by;
                self.enemies.remove(i);
                self.credit_kill(record, Some(killer));
            } else {
                i += 1;
            }
        }
    }
}

/// Compile a program for a tower; on refusal, fall back to a minimal idle
/// runtime and return the refusal text.
pub fn compile_or_idle(program_json: &str, x: f64, y: f64) -> (Runtime, Option<String>) {
    match compile(program_json) {
        Ok(prog) => (Runtime::new(prog, x, y), None),
        Err(errors) => {
            let msg = errors.iter().map(|e| e.to_string()).collect::<Vec<_>>().join("; ");
            let mut idle = compile(
                r#"{"version":1,"nodes":[{"id":"s","type":"flow.start","x":0,"y":0}],"edges":[]}"#,
            )
            .expect("idle program compiles");
            // The placeholder is not a real program: it must not overwrite
            // the row's program JSON.
            idle.source = String::new();
            (Runtime::new(idle, x, y), Some(msg))
        }
    }
}

// ---- per-tower reader and spawn queue ----

#[derive(Default)]
struct SpawnQueue {
    spawns: Vec<(&'static str, f64)>,
    /// Decide requests captured this tick (006 P4): the reducer dedups by
    /// digest and writes the `decide_requests` rows.
    pends: Vec<DecisionRequest>,
    /// Fallback answers drawn on decide timeouts (D5: the draw consumed
    /// the stream; the reducer writes the public fallback answer row and
    /// raises the degraded bit).
    fallbacks: Vec<(String, DecisionAnswer)>,
    degraded: bool,
}

impl Host for SpawnQueue {
    fn spawn(&mut self, weapon: &'static str, heading_deg: f64) {
        self.spawns.push((weapon, wrap(heading_deg)));
    }
    fn pend_decision(&mut self, request: DecisionRequest) {
        self.pends.push(request);
    }
    fn fallback_decision(&mut self, digest: String, answer: DecisionAnswer) {
        self.fallbacks.push((digest, answer));
        self.degraded = true;
    }
}

/// Snapshot of a tower's runtime context at the start of its tick. The
/// reader sees the world through it — enemies as of this tower's turn,
/// position/heading/mode as of tick start.
struct TowerReader<'a> {
    enemies: &'a [Enemy],
    tick_no: u64,
    /// The roster's purses (027 D6): board state, not actors (D3). The
    /// interpreting tower's owner scopes `value.resource` (027 R25).
    purses: &'a [SimPlayer],
    /// The interpreting tower's owner.
    owner: u32,
    x: f64,
    y: f64,
    heading: f64,
    target_mode: &'static str,
    rng: &'a mut ChaCha12Rng,
    /// The tick's hydrated decide answers, keyed by digest (006 P4c);
    /// `decision_answer` takes one out — a consumed answer cannot feed a
    /// second frame — and records the digest for the reducer's write-back.
    answers: &'a mut HashMap<String, DecisionAnswer>,
    consumed: &'a mut Vec<String>,
    /// The world's digest salt (006 R3), read straight through to the
    /// decide captures.
    digest_salt: [u8; 32],
}

impl<'a> TowerReader<'a> {
    /// The selected enemy under the target mode (ties break on lower id).
    fn select(&self) -> Option<&'a Enemy> {
        match self.target_mode {
            "strongest" => self
                .enemies
                .iter()
                .min_by(|a, b| cmp_f64_desc(a.hp, b.hp).then(a.id.cmp(&b.id))),
            "advanced" => self.enemies.iter().min_by(|a, b| {
                cmp_f64_asc(dist(a.x, a.y, 0.0, 0.0), dist(b.x, b.y, 0.0, 0.0)).then(a.id.cmp(&b.id))
            }),
            _ => self.enemies.iter().min_by(|a, b| {
                cmp_f64_asc(dist(a.x, a.y, self.x, self.y), dist(b.x, b.y, self.x, self.y))
                    .then(a.id.cmp(&b.id))
            }),
        }
    }

    fn enemy_velocity(e: &Enemy) -> (f64, f64) {
        let d = dist(e.x, e.y, 0.0, 0.0).max(1e-9);
        // Archetype speed relative to the world baseline: the enemy row's
        // speed is already the archetype's absolute speed.
        (-(e.x / d) * e.speed, -(e.y / d) * e.speed)
    }
}

fn cmp_f64_asc(a: f64, b: f64) -> std::cmp::Ordering {
    a.partial_cmp(&b).unwrap_or(std::cmp::Ordering::Equal)
}
fn cmp_f64_desc(a: f64, b: f64) -> std::cmp::Ordering {
    b.partial_cmp(&a).unwrap_or(std::cmp::Ordering::Equal)
}

impl WorldReader for TowerReader<'_> {
    fn heading(&self) -> f64 {
        self.heading
    }

    fn bearing(&self) -> f64 {
        match self.select() {
            Some(e) => wrap((e.y - self.y).atan2(e.x - self.x).to_degrees()),
            None => self.heading,
        }
    }

    /// Intercept bearing for the wired weapon descriptor assuming constant
    /// enemy velocity — the generalized 2D solve of the prototype's lane
    /// form. `direct` and `none` ride the descriptor (016 D5): direct is
    /// instant, none never compensates; `speed` solves with the weapon's
    /// authored lead factor as the intercept speed.
    fn lead_bearing(&mut self, weapon: &crate::content::Weapon) -> f64 {
        let Some(e) = self.select() else {
            return self.heading;
        };
        let e = *e;
        let direct = || wrap((e.y - self.y).atan2(e.x - self.x).to_degrees());
        match weapon.lead_behavior {
            crate::content::LeadBehavior::Direct | crate::content::LeadBehavior::None => direct(),
            crate::content::LeadBehavior::Speed => {
                let (vx, vy) = TowerReader::enemy_velocity(&e);
                let s = weapon.lead_factor;
                let rel_x = e.x - self.x;
                let rel_y = e.y - self.y;
                // |rel + v·t| = s·t  →  (v·v − s²)t² + 2(rel·v)t + |rel|² = 0
                let a = vx * vx + vy * vy - s * s;
                let b = 2.0 * (rel_x * vx + rel_y * vy);
                let c = rel_x * rel_x + rel_y * rel_y;
                let disc = b * b - 4.0 * a * c;
                if disc < 0.0 {
                    return direct();
                }
                let sq = disc.sqrt();
                let t1 = (-b + sq) / (2.0 * a);
                let t2 = (-b - sq) / (2.0 * a);
                let t = [t1, t2]
                    .into_iter()
                    .filter(|t| t.is_finite() && *t > 0.0)
                    .min_by(|p, q| cmp_f64_asc(*p, *q));
                match t {
                    Some(t) => wrap((rel_y + vy * t).atan2(rel_x + vx * t).to_degrees()),
                    None => direct(),
                }
            }
        }
    }

    fn distance(&mut self) -> f64 {
        match self.select() {
            Some(e) => sanitize(dist(e.x, e.y, self.x, self.y)),
            None => sanitize(f64::INFINITY), // clamps to NUM_CAP: gates read false
        }
    }

    /// The selected enemy's tag read (016 D6); the no-target read returns
    /// false (016 D8).
    fn target_tag(&self, tag: crate::language::types::Tag) -> bool {
        match self.select() {
            Some(e) => e.record.tags.contains(&tag),
            None => false,
        }
    }

    fn count(&self) -> f64 {
        self.enemies.len() as f64
    }

    fn tick(&self) -> f64 {
        self.tick_no as f64
    }

    fn resource(&self) -> f64 {
        // The interpreting tower's owner's credits (027 R25): board state
        // keyed by the owner id, never the actor. A purseless read (a
        // tower id with no roster row) reads 0 — it never happens on a
        // hydrated world.
        self.purses
            .iter()
            .find(|p| p.id == self.owner)
            .map(|p| p.credits)
            .unwrap_or(0.0)
    }

    fn random(&mut self, min: f64, max: f64) -> f64 {
        let (lo, hi) = if min <= max { (min, max) } else { (max, min) };
        lo + draw01(self.rng) * (hi - lo)
    }

    fn decision_answer(&mut self, digest: &str) -> Option<DecisionAnswer> {
        let answer = self.answers.remove(digest)?;
        self.consumed.push(digest.to_owned());
        Some(answer)
    }

    fn digest_salt(&self) -> [u8; 32] {
        self.digest_salt
    }
}

// ---- the hidden stream (006 D1): keyed ChaCha12 ----

/// One draw in [0, 1): the top 53 bits of a u64 from the generator, divided
/// by 2^53 — the exact mapping the former xorshift `rng01` gave its call
/// sites. Draw formulas and bands moved unchanged; only the stream differs.
pub fn draw01(rng: &mut ChaCha12Rng) -> f64 {
    (rng.next_u64() >> 11) as f64 / (1u64 << 53) as f64
}

/// Expand a 64-bit seed into a 32-byte key: the u64 written little-endian
/// into each of the four word slots of `[u8; 32]`, occurrence `i` rotated by
/// `17·i` bits so identical words never align. The same expansion `init`
/// applies to the publish-timestamp micros — it spreads one u64's entropy
/// across the key, it does not create any. Tests inject fixed keys through
/// the `SimState::new` seam via this helper; the sim itself never builds keys.
pub fn expand_key_u64(seed: u64) -> [u8; 32] {
    let mut key = [0u8; 32];
    for (i, word) in key.chunks_exact_mut(8).enumerate() {
        word.copy_from_slice(&seed.rotate_left(17 * i as u32).to_le_bytes());
    }
    key
}

/// A program's energy draw (019 P4.5): its node energies plus each wired
/// weapon's record energy. The wire JSON the clients push is converted to
/// the content model first — one pricing path, `program_energy_draw`. None
/// when the JSON does not parse (the compile gate upstream already
/// refused it).
pub fn program_draw(program_json: &str) -> Option<f64> {
    let wire: crate::language::types::ProgramJson = serde_json::from_str(program_json).ok()?;
    Some(Content::shared().program_energy_draw(&wire_to_program(wire)))
}

/// Wire shape → content model. The inverse of [`program_to_wire`]; the
/// pricing path for everything a client pushes.
pub fn wire_to_program(wire: crate::language::types::ProgramJson) -> crate::language::types::Program {
    use crate::language::types::{Edge, Node, Program};
    Program {
        version: wire.version as u32,
        nodes: wire
            .nodes
            .into_iter()
            .map(|n| Node {
                id: n.id,
                type_key: n.type_,
                x: n.x,
                y: n.y,
                fields: n
                    .fields
                    .into_iter()
                    .map(|(k, v)| {
                        let value = serde_json::to_value(&v).expect("field value serializes");
                        (k, value)
                    })
                    .collect(),
            })
            .collect(),
        edges: wire
            .edges
            .into_iter()
            .map(|e| Edge {
                from: e.from.node,
                to: e.to.node,
                from_port: e.from.pin,
                to_port: e.to.pin,
            })
            .collect(),
    }
}

/// Convert a content-model program (the scorecard's reference programs) to
/// the wire shape the compiler takes.
pub fn program_to_wire(program: &crate::language::types::Program) -> String {
    let wire = crate::language::types::ProgramJson {
        version: 1,
        nodes: program
            .nodes
            .iter()
            .map(|n| crate::language::types::NodeJson {
                id: n.id.clone(),
                type_: n.type_key.clone(),
                x: n.x,
                y: n.y,
                fields: n
                    .fields
                    .iter()
                    .map(|(k, v)| (k.clone(), serde_json::from_value(v.clone()).expect("field value")))
                    .collect(),
            })
            .collect(),
        edges: program
            .edges
            .iter()
            .map(|e| crate::language::types::EdgeJson {
                from: crate::language::types::PinRef {
                    node: e.from.clone(),
                    pin: e.from_port.clone(),
                },
                to: crate::language::types::PinRef { node: e.to.clone(), pin: e.to_port.clone() },
            })
            .collect(),
    };
    serde_json::to_string(&wire).expect("wire program serializes")
}

// ---- scorecard harness ----

#[derive(Debug, Clone, PartialEq)]
pub struct ScenarioRow {
    pub program: &'static str,
    pub situation: &'static str,
    /// The squads the live planner actually fielded, in walk-in order —
    /// each cell plans against the whole roster, so this is the planner's
    /// answer to the program's defense profile.
    pub squads: Vec<String>,
    pub spawned: u32,
    pub killed: u32,
    pub leaked: u32,
    /// The highest wave the run reached — the war-size read behind the
    /// leak counts.
    pub waves: u32,
    pub shots: u32,
    pub hits: u32,
    pub first_kill_tick: Option<u64>,
    pub error: Option<String>,
}

/// Run one reference program through the live planner (019 P4.7): the wave
/// fields the WHOLE squad roster — the planner answers the program's
/// defense profile with whatever squads score highest — and the Core
/// stays up so 3000-tick runs stay comparable. Same pure sim the
/// scheduled tick runs.
pub fn run_scenario(
    program: &'static str,
    program_json: &str,
    situation: &'static str,
    ticks: u32,
    seed: u64,
) -> ScenarioRow {
    let mut state = SimState::new(SimConfig::scorecard(), expand_key_u64(seed), program_json);
    for _ in 0..ticks {
        state.step();
    }
    let spawned = state.stats.kills + state.stats.leaks + state.enemies.len() as u32;
    ScenarioRow {
        program,
        situation,
        squads: state.squad_spawns.clone(),
        spawned,
        killed: state.stats.kills,
        leaked: state.stats.leaks,
        waves: state.highest_wave,
        shots: state.stats.shots,
        hits: state.stats.hits,
        first_kill_tick: state.stats.first_kill_tick,
        error: state.towers.first().and_then(|m| m.rt.error.clone()),
    }
}

/// Compile a program with a context, used by tests and the reducer path.
pub fn compiled(program_json: &str) -> Result<CompiledProgram, String> {
    compile(program_json).map_err(|errors| {
        errors.iter().map(|e| e.to_string()).collect::<Vec<_>>().join("; ")
    })
}
