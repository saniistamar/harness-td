//! The world simulation core: circular arena, tower at center, plan-driven
//! waves (018 D1: budgeted squads arranged at the boundary from
//! `data/game`), projectiles, modules, economy. The scorecard rig keeps a
//! fixed-interval archetype spawner for its pinned situations until P4.7.
//!
//! Pure over plain structs — no spacetime types. The tick reducer hydrates a
//! `SimState` from the table rows, steps one tick, and writes back; the
//! scorecard harness drives the same `step` headlessly for thousands of ticks.

use crate::content::{Content, Effect, ProfileTag, WeaponFamily};
use crate::geom::{ARENA_RADIUS, TOWER_RADIUS, dist};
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
/// Tower integrity; a depleted tower restarts the wave.
pub const INTEGRITY_MAX: f64 = 100.0;
/// A wall gap between ticks longer than this many seconds is a pause (a
/// sprite pause resumed): the resumed tick steps the sim once — never
/// catch-up — and `world.pause_skips` counts it. The plan's wave-relative
/// ticks advance by the one simulated tick, never by the gap (018 D1).
pub const PAUSE_GAP_SECS: u64 = 5;
/// Placement cost: rises with the module count already placed (018 R28:
/// the data's base × exponent^n).
pub fn place_cost(existing: usize) -> f64 {
    place_cost_from(&Content::shared().economy, existing)
}
/// The pure placement rule over an economy record — the seam the tests
/// drive with edited data.
pub(crate) fn place_cost_from(economy: &crate::content::Economy, existing: usize) -> f64 {
    economy.placement_base as f64 * (economy.placement_exponent as f64).powi(existing as i32)
}
/// The live module cap (018 P3.2/P3.3): the data's base plus every owned
/// module-cap raise, repeatable ladder tiers included. `owned` is the
/// world row's tech set — the reducer path reads it; the rig keeps its
/// pinned preset.
pub fn module_cap(owned: &[String]) -> u32 {
    let content = Content::shared();
    let mut cap = content.module_cap_base;
    for id in owned {
        if let Some(node) = content.tech_tree.iter().find(|t| t.id == *id) {
            if let Effect::RaiseModuleCap { amount } = node.effect {
                cap += amount;
            }
        }
    }
    cap
}

/// Move cost: rises with the wave number (018 R28: the data's base plus
/// every `move_divisor` ticks of wave past the first).
pub fn move_cost(wave: u32) -> f64 {
    move_cost_from(&Content::shared().economy, wave)
}
/// The pure move rule over an economy record — the seam the tests drive
/// with edited data.
pub(crate) fn move_cost_from(economy: &crate::content::Economy, wave: u32) -> f64 {
    economy.move_base as f64 + ((wave.saturating_sub(1)) / economy.move_divisor) as f64
}
/// Boot resource: covers two placements at wave 1 costs (018 R28: the
/// data's wallet start).
pub fn boot_resource() -> f64 {
    Content::shared().economy.wallet_start as f64
}
/// Where the boot module stands: east of the tower. Every enemy approach
/// path passes within 200 units of this point — the sweep disc covers the
/// whole rim (closest approach to (200,0) on any path is 200·|sin φ| ≤ 200).
pub const BOOT_MODULE_POS: (f64, f64) = (200.0, 0.0);
/// The headless runs' digest salt (006 R3): production worlds hydrate the
/// per-world salt from the private `rng_secrets` row; the pure core's
/// fixed-seam default pins one salt so headless digests stay stable.
pub const HEADLESS_DIGEST_SALT: [u8; 32] = [0; 32];

// ---- the wave plan (018 D1) — hidden scoring knobs (R6: tunable) ----

/// Per-tag hidden weights: how strongly a squad's profile tag reads the
/// typed defense profile. The profiles are public; these are not.
const PLAN_TAG_WEIGHTS: &[(ProfileTag, f64)] = &[
    (ProfileTag::AllSwarm, 0.6),
    (ProfileTag::ShieldFront, 0.9),
    (ProfileTag::TankBack, 0.7),
    (ProfileTag::Pincer, 0.8),
    (ProfileTag::SplitArc, 0.6),
    (ProfileTag::EliteEscort, 0.8),
    (ProfileTag::TankColumn, 0.7),
    (ProfileTag::Fast, 0.5),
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
pub const SHELL_SPEED: f64 = 6.0;
pub const SHELL_DMG: f64 = 4.0;
pub const SHELL_SPLASH: f64 = 55.0;
pub const SHELL_R: f64 = 6.0;
pub const SHELL_TTL: u32 = 240;
/// Beams one-shot wave-1 chasers and swarms, two-shot tanks.
pub const BEAM_DMG: f64 = 4.0;
/// Hitscan range 300: every enemy approach passes within 240 of the module
/// (closest walked approach is 200·|sin φ| + 40 at the leak ring), so an
/// aimed beam can engage anything from the boot position.
pub const BEAM_RANGE: f64 = 300.0;
pub const BEAM_WIDTH: f64 = 12.0;
pub const BEAM_FX_TTL: u32 = 6;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EnemyKind {
    Chaser,
    Swarm,
    Tank,
    /// The armored body: its authored front arc blocks beams (018 P2.1) —
    /// beams approaching inside `shieldArcDeg` splash off, outside it they
    /// land.
    Shield,
}

impl EnemyKind {
    pub fn as_str(self) -> &'static str {
        match self {
            EnemyKind::Chaser => "chaser",
            EnemyKind::Swarm => "swarm",
            EnemyKind::Tank => "tank",
            EnemyKind::Shield => "shield",
        }
    }
    pub fn parse(s: &str) -> Self {
        match s {
            "swarm" => EnemyKind::Swarm,
            "tank" => EnemyKind::Tank,
            "shield" => EnemyKind::Shield,
            _ => EnemyKind::Chaser,
        }
    }
    /// The record behind the kind (the constructor binds every id to a
    /// record, so the lookup cannot miss).
    pub(crate) fn record(self) -> &'static crate::content::Enemy {
        Content::shared()
            .enemy(self.as_str())
            .expect("data/game: every sim archetype has a record")
    }
    /// HP as a ratio of the chaser record's (crate-visible so the tests can
    /// price expected rows). The scorecard rig prices its presets through
    /// it; live worlds spawn the record values directly.
    pub(crate) fn hp_mult(self) -> f64 {
        let chaser = EnemyKind::Chaser.record().hp;
        self.record().hp / chaser
    }
    /// Speed as a ratio of the chaser record's.
    pub(crate) fn speed_mult(self) -> f64 {
        let chaser = EnemyKind::Chaser.record().speed;
        self.record().speed / chaser
    }
    /// Collision radius: the enclosing circle of the authored hitbox.
    fn radius(self) -> f64 {
        hitbox_radius(&self.record().hitbox)
    }
    /// Damage to the tower on leak — the record's authored leak.
    fn leak_damage(self) -> f64 {
        self.record().leak
    }
}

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
/// depth toward the tower; the formation is authored across x ∈ [55, 245],
/// centered on 150) placed at the spawn's rim bearing.
pub(crate) fn formation_position(bearing: f64, mx: f64, my: f64) -> (f64, f64) {
    let rad = bearing.to_radians();
    let (c, s) = (rad.cos(), rad.sin());
    let (fx, fy) = (-c, -s); // forward: toward the tower
    let (rx, ry) = (s, -c); // right: the formation's lateral axis
    let (ox, oy) = (mx - 150.0, my);
    let x = rad.cos() * ARENA_RADIUS + rx * ox + fx * oy;
    let y = rad.sin() * ARENA_RADIUS + ry * ox + fy * oy;
    (x, y)
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Enemy {
    pub id: u64,
    pub kind: EnemyKind,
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
    pub x1: f64,
    pub y1: f64,
    pub x2: f64,
    pub y2: f64,
    pub ttl: u32,
}

/// A player module: its interpreter runtime plus its id. Position, heading,
/// frame, latch and target mode all live inside the runtime.
#[derive(Debug, Clone)]
pub struct ModuleUnit {
    pub id: u32,
    pub rt: Runtime,
}

/// A named wave event rolled at the boundary (006 D2). The live boundary
/// rolls retired with the fixed timer (018 D1); the type survives as the
/// scorecard rig's pinned preset vocabulary (stream+surge and friends)
/// until P4.7 re-aims the situations.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WaveEvent {
    /// No event this wave.
    None,
    /// Spawn interval ×1.6 — spawns arrive at ×1/1.6 rate.
    Surge,
    /// HP ×1.4, speed ×0.75.
    Armored,
    /// Speed ×1.3, HP ×0.6.
    Swarm,
}

/// One wave's boundary modifier (006 D2). The live boundary rolls retired
/// with the fixed timer (018 D1: the wave is planned at the boundary, not
/// rolled); the type and its pinned presets survive as the scorecard rig's
/// situation vocabulary until P4.7 re-aims the matrix. Live worlds carry
/// NONE for the whole wave.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct WaveModifier {
    pub event: WaveEvent,
    /// Interval, HP and speed multipliers over the situation's authored
    /// pacing and stat bases.
    pub spawn_interval_mult: f64,
    pub hp_mult: f64,
    pub speed_mult: f64,
    /// Legacy mix wobble slots (retired shape; the row carries them until
    /// P5.4 reshapes the wave row).
    pub mix_shift: [f64; 3],
    /// Legacy elite flag (retired with the live rolls).
    pub elites: bool,
}

impl WaveModifier {
    /// No rolls: boot, resets, and every live wave — the planner drives
    /// the pressure now.
    pub const NONE: Self = Self {
        event: WaveEvent::None,
        spawn_interval_mult: 1.0,
        hp_mult: 1.0,
        speed_mult: 1.0,
        mix_shift: [0.0; 3],
        elites: false,
    };
    /// The surge event's nominal rolls, pinned exactly for the scorecard:
    /// interval ×1.6, everything else neutral.
    pub const SURGE: Self = Self {
        event: WaveEvent::Surge,
        spawn_interval_mult: 1.6,
        hp_mult: 1.0,
        speed_mult: 1.0,
        mix_shift: [0.0; 3],
        elites: false,
    };
    /// The armored event's nominal rolls, pinned exactly for the scorecard:
    /// HP ×1.4, speed ×0.75.
    pub const ARMORED: Self = Self {
        event: WaveEvent::Armored,
        spawn_interval_mult: 1.0,
        hp_mult: 1.4,
        speed_mult: 0.75,
        mix_shift: [0.0; 3],
        elites: false,
    };
    /// The surge envelope worst case, pinned exactly for the scorecard:
    /// interval ×1.36 (0.85 × 1.6), the fastest rate the rolled surge could
    /// reach.
    pub const SURGE_WORST: Self = Self {
        event: WaveEvent::Surge,
        spawn_interval_mult: 0.85 * 1.6, // 1.36
        hp_mult: 1.0,
        speed_mult: 1.0,
        mix_shift: [0.0; 3],
        elites: false,
    };
    /// The armored envelope worst case, pinned exactly for the scorecard:
    /// HP ×1.61 (1.15 × 1.4), speed ×0.8625 (1.15 × 0.75), pacing neutral.
    pub const ARMORED_WORST: Self = Self {
        event: WaveEvent::Armored,
        spawn_interval_mult: 1.0,
        hp_mult: 1.15 * 1.4, // 1.61
        speed_mult: 1.15 * 0.75, // 0.8625
        mix_shift: [0.0; 3],
        elites: false,
    };
}

/// Scorecard-rig archetype mix policy: each situation pins one archetype.
/// The live progression curve retired with the boundary rolls (018 D1:
/// composition is the plan's business now).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mix {
    ChaserOnly,
    SwarmOnly,
    TankOnly,
    /// The M3 scorecard situation: shield-only spawns — the front arc
    /// blocks beams.
    ShieldOnly,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SimConfig {
    /// Plan-driven wave progression (live). The scorecard rig disables it:
    /// its situations pace a fixed archetype stream through the config
    /// fields below, without boundaries or planning.
    pub waves_enabled: bool,
    /// Depleted integrity restarts the wave (scorecard runs disable this to
    /// keep 3000-tick runs comparable, like the prototype's lives-free sim).
    pub integrity_enabled: bool,
    /// Rig-only pacing and stat bases (the situation presets); the live
    /// planner prices bodies from the records instead.
    pub spawn_interval: f64,
    pub enemy_hp: f64,
    pub enemy_speed: f64,
    pub mix: Mix,
    /// Preset boundary modifier for the rig's modifier situations (006 D7);
    /// live worlds carry NONE.
    pub modifier: WaveModifier,
}

impl SimConfig {
    /// The live defaults: the wave is planned at the boundary from the
    /// records (018 D1); the rig-only fields stay zero.
    pub fn live() -> Self {
        SimConfig {
            waves_enabled: true,
            integrity_enabled: true,
            spawn_interval: 0.0,
            enemy_hp: 0.0,
            enemy_speed: 0.0,
            mix: Mix::ChaserOnly,
            modifier: WaveModifier::NONE,
        }
    }

    /// The rig's effective spawn interval: the situation's authored pacing
    /// × its pinned modifier.
    fn spawn_interval_now(&self) -> f64 {
        self.spawn_interval * self.modifier.spawn_interval_mult
    }

    /// The rig's effective base HP: the situation's authored base × its
    /// pinned modifier (the kind's record ratio applies on top at spawn).
    fn hp_now(&self) -> f64 {
        self.enemy_hp * self.modifier.hp_mult
    }
}

// ---- the wave plan (018 D1: the wave is arranged at the boundary) ----

/// The typed defense profile (014 D8): the wave AI reads the defense's
/// shape from public state — never a journal or program handle, and never
/// the aiming policy (016 D9: `target_mode` is not a feature).
#[derive(Debug, Clone, Default, PartialEq)]
pub struct DefenseProfile {
    pub module_count: u32,
    /// The distinct weapon families wired into any module's
    /// `flow.fire` / `value.lead`, in catalog order.
    pub families: Vec<WeaponFamily>,
    /// The largest single program's energy draw.
    pub peak_energy: f64,
    pub module_cap: u32,
    /// Leaks this run; kills this wave (the recent-read the profile
    /// carries until P5's journal rows refine it).
    pub leaks: u32,
    pub kills: u32,
    pub integrity: f64,
    /// The distinct node type keys across every loaded program, sorted.
    pub node_types: Vec<String>,
}

/// One planned spawn of the wave: which squad, on which slot, at which
/// wave-relative tick, and at which rim bearing (018 D1).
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
    /// How many of the ordered spawns have fired (a prefix — spawns fire in
    /// tick order).
    pub fired: u32,
}

impl WavePlan {
    /// The wave-relative tick by which every member of every planned squad
    /// has walked in (018 R25): the last spawn tick + 1 (the fire tick) +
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
/// lifts a squad's selection score (018 D1: the profiles are public, the
/// scoring is not). The features consume the whole profile (018 R29) —
/// module count, families, peak energy, module cap, leaks, kills,
/// integrity and node types — so no field is dead and no single tag
/// stack runs the band away.
fn tag_multiplier(tag: ProfileTag, profile: &DefenseProfile) -> f64 {
    let weight = PLAN_TAG_WEIGHTS
        .iter()
        .find(|(t, _)| *t == tag)
        .map(|(_, w)| *w)
        .unwrap_or(0.0);
    let beam = profile.families.contains(&WeaponFamily::Beam);
    let grenade = profile.families.contains(&WeaponFamily::Grenade);
    let feature = match tag {
        // punishes single-target fire, and bites a leaky field
        ProfileTag::AllSwarm => !grenade || profile.leaks > 0,
        // punishes a beam-only program
        ProfileTag::ShieldFront | ProfileTag::TankBack => beam,
        // punish one static firing arc, or a narrow program vocabulary
        ProfileTag::Pincer => profile.module_count <= 1,
        ProfileTag::SplitArc => {
            profile.module_count <= 1 || profile.node_types.len() < 4
        }
        // punishes a defense with no burst, a thin draw, or a wounded tower
        ProfileTag::EliteEscort => {
            !grenade || profile.peak_energy < 12.0 || profile.integrity <= 50.0
        }
        // punishes a short-range cone, or a defense committed to its cap
        ProfileTag::TankColumn => {
            profile.module_count <= 2 || profile.module_cap <= profile.module_count + 1
        }
        // punishes a slow splash
        ProfileTag::Fast => grenade,
        // punishes a mixed defense's split attention
        ProfileTag::Saturation => profile.module_count >= 2,
        // punishes a single-family answer, or an unproven defense
        ProfileTag::Mixed => profile.families.len() <= 1 || profile.kills == 0,
    };
    if feature {
        weight
    } else {
        0.0
    }
}

/// A squad's selection score at the boundary: the authored base score
/// lifted by the tag matches against the defense profile. The lift
/// saturates at one — the tags never more than double a squad — so a
/// maxed beam-only kit cannot run the 25% band down to one squad (018
/// R29/C2). Crate-visible: the profile tests read it directly.
pub(crate) fn squad_score(squad: &crate::content::Squad, profile: &DefenseProfile) -> f64 {
    let lift: f64 = squad.profile.iter().map(|t| tag_multiplier(*t, profile)).sum();
    squad.score as f64 * (1.0 + lift.min(1.0))
}

/// Plan one wave (018 D1). Deterministic given the defense profile and the
/// nonce: the multiset is selected greedily by score within the budget P
/// (top-band ties break on the nonce-seeded chain), ordered cheapest-first,
/// then scheduled onto the slots — slot `s` first ready ⌊s·X/S⌋ after the
/// boundary and every X after a fire, one spawn per tick — with the single
/// score-paired fold: one spawn delayed onto the next spawn's tick, which
/// shifts that slot's clock by the delay. Leftover budget is lost.
pub fn plan_for(wave: u32, profile: &DefenseProfile, nonce: u64) -> WavePlan {
    let content = Content::shared();
    let (budget, slots) = content.wave_params(wave);
    let x = content.cooldown_ticks();
    let mut rng = ChaCha12Rng::from_seed(expand_key_u64(nonce));

    // 1. Select the multiset: repeatedly take a top-band squad that fits
    //    the remaining budget, until nothing fits.
    let squads = &content.squads;
    let scores: Vec<f64> = squads.iter().map(|s| squad_score(s, profile)).collect();
    let mut chosen: Vec<usize> = Vec::new();
    let mut remaining = budget;
    while remaining >= squads.iter().map(|s| s.cost).min().expect("at least one squad") {
        let mut candidates: Vec<usize> =
            (0..squads.len()).filter(|i| squads[*i].cost <= remaining).collect();
        candidates.sort_by(|a, b| scores[*b].total_cmp(&scores[*a]).then(a.cmp(b)));
        let top = scores[candidates[0]];
        let band: Vec<usize> = candidates
            .iter()
            .copied()
            .filter(|i| scores[*i] >= top * (1.0 - PLAN_SCORE_BAND))
            .collect();
        let pick = band[(draw01(&mut rng) * band.len() as f64) as usize % band.len()];
        chosen.push(pick);
        remaining -= squads[pick].cost;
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
                bearing: draw01(&mut rng) * std::f64::consts::TAU,
            }
        })
        .collect();

    // 4. The pair (018 D1): at most one, emergent — two consecutive
    //    top-band spawns on different slots fold onto one tick. The earlier
    //    spawn delays onto the next spawn's tick and that slot's clock
    //    (every later fire on it) shifts by the delay. The refit re-places
    //    every spawn at its shifted tick, floored by its slot's X-gap and
    //    bumped off taken ticks, so the constraints survive the fold.
    let top_score = scores.iter().cloned().fold(f64::NEG_INFINITY, f64::max);
    let band_floor = top_score * (1.0 - PLAN_SCORE_BAND);
    let candidates: Vec<usize> = (0..spawns.len().saturating_sub(1))
        .filter(|i| {
            let (a, b) = (spawns[*i], spawns[*i + 1]);
            a.slot != b.slot && scores[a.squad] >= band_floor && scores[b.squad] >= band_floor
        })
        .collect();
    let picked = candidates
        .get((draw01(&mut rng) * candidates.len() as f64) as usize)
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

    WavePlan {
        wave,
        started_at: 0,
        nonce,
        spawns,
        fired: 0,
    }
}

/// The scorecard situations — the stream/rush/tanks analogues, the two
/// event-nominal pins (stream+surge, armored+tanks) and the two envelope
/// worst-case pins (surge+worst, armored+worst).
pub const SITUATIONS: &[(&str, SimConfig)] = &[
    (
        "stream",
        SimConfig {
            waves_enabled: false,
            integrity_enabled: false,
            spawn_interval: 40.0,
            enemy_hp: 3.0,
            enemy_speed: 0.6,
            mix: Mix::ChaserOnly,
            modifier: WaveModifier::NONE,
        },
    ),
    (
        "rush",
        SimConfig {
            waves_enabled: false,
            integrity_enabled: false,
            spawn_interval: 20.0,
            enemy_hp: 4.0, // swarm ×0.5 → 2 effective HP
            enemy_speed: 1.0,
            mix: Mix::SwarmOnly,
            modifier: WaveModifier::NONE,
        },
    ),
    (
        "tanks",
        SimConfig {
            waves_enabled: false,
            integrity_enabled: false,
            spawn_interval: 30.0,
            enemy_hp: 8.0,
            enemy_speed: 0.4,
            mix: Mix::TankOnly,
            modifier: WaveModifier::NONE,
        },
    ),
    (
        // M3: the wave-8 analogue — shield-only spawns at a wave-8 pace.
        // Beam-only programs deal literally nothing; shell programs hold.
        "shield",
        SimConfig {
            waves_enabled: false,
            integrity_enabled: false,
            spawn_interval: 60.0,
            enemy_hp: 2.0,   // ×8 shield mult → 16 effective HP
            enemy_speed: 1.0, // ×0.5 shield mult → 0.5 u/tick, like live wave 8
            mix: Mix::ShieldOnly,
            modifier: WaveModifier::NONE,
        },
    ),
    (
        // 006 D7 event-nominal pin: the stream pacing with the surge
        // event's bare interval multiplier — spawns arrive at ×1/1.6 rate.
        // No jitter, no mix wobble: the situation pins the multiplier's
        // exact effect at the fixed seed.
        "stream+surge",
        SimConfig {
            waves_enabled: false,
            integrity_enabled: false,
            spawn_interval: 40.0,
            enemy_hp: 3.0,
            enemy_speed: 0.6,
            mix: Mix::ChaserOnly,
            modifier: WaveModifier::SURGE,
        },
    ),
    (
        // 006 D7 event-nominal pin: the tanks pacing with the armored
        // event's bare multipliers — HP ×1.4 on the ×3 tank curve,
        // speed ×0.75 on the already-slow crawl.
        "armored+tanks",
        SimConfig {
            waves_enabled: false,
            integrity_enabled: false,
            spawn_interval: 30.0,
            enemy_hp: 8.0,
            enemy_speed: 0.4,
            mix: Mix::TankOnly,
            modifier: WaveModifier::ARMORED,
        },
    ),
    (
        // 006 D7 envelope worst case: surge composed with the adverse
        // interval-jitter edge — interval ×1.36 (0.85 × 1.6), the fastest
        // rate the live surge can roll. Nominal stream pacing otherwise.
        "surge+worst",
        SimConfig {
            waves_enabled: false,
            integrity_enabled: false,
            spawn_interval: 40.0,
            enemy_hp: 3.0,
            enemy_speed: 0.6,
            mix: Mix::ChaserOnly,
            modifier: WaveModifier::SURGE_WORST,
        },
    ),
    (
        // 006 D7 envelope worst case: armored composed with the adverse
        // HP-and-speed jitter edge — HP ×1.61 (1.15 × 1.4) on the ×3 tank
        // curve, speed ×0.8625 (1.15 × 0.75) on the crawl. Pacing stays
        // neutral, like the live armored roll.
        "armored+worst",
        SimConfig {
            waves_enabled: false,
            integrity_enabled: false,
            spawn_interval: 30.0,
            enemy_hp: 8.0,
            enemy_speed: 0.4,
            mix: Mix::TankOnly,
            modifier: WaveModifier::ARMORED_WORST,
        },
    ),
];

pub fn situation(name: &str) -> SimConfig {
    SITUATIONS
        .iter()
        .find(|(n, _)| *n == name)
        .map(|(_, c)| *c)
        .unwrap_or_else(|| panic!("unknown situation: {name}"))
}

#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct Stats {
    pub kills: u32,
    pub leaks: u32,
    pub shots: u32,
    pub hits: u32,
    pub first_kill_tick: Option<u64>,
}

#[derive(Debug, Clone)]
pub struct SimState {
    pub config: SimConfig,
    pub tick_no: u64,
    pub integrity: f64,
    pub resource: f64,
    pub wave: u32,
    pub highest_wave: u32,
    /// The hidden stream's generator (006 D1): keyed ChaCha12, hydrated from
    /// the private `rng_secrets` row. Draws advance it; the reducer snapshots
    /// 32 fresh bytes after the tick as the next tick's seed. `step()` parks
    /// it out of the field (`None`) for the module loop, so a draw spelled
    /// `self.rng` there panics instead of silently reading a placeholder
    /// stream.
    pub rng: Option<ChaCha12Rng>,
    /// The rig's spawn timer (situations pace their archetype stream with
    /// it). The live planner does not use it — spawns fire on plan ticks.
    pub spawn_timer: f64,
    /// Retired with the fixed wave window (018 P2.5): the column rides on
    /// the wave_states row until P5.4 reshapes it; always 0.
    pub wave_timer: u32,
    /// The current wave's plan (018 D1). `None` until the first live tick
    /// plans it (the chain must be unparked) — the scorecard rig never
    /// plans.
    pub plan: Option<WavePlan>,
    /// The plan changed this tick (planned, re-planned on death, or
    /// advanced at the boundary): the reducer upserts the private row.
    pub plan_dirty: bool,
    /// Set on a death re-plan: the fired-spawn rows of THIS wave retire
    /// with the dead attempt.
    pub plan_retired_wave: Option<u32>,
    pub next_id: u64,
    pub next_module_id: u32,
    /// Wave restarts on depleted integrity this run (R12 observability).
    pub restarts: u64,
    /// Lifetime kills across every wave this run (M1 measurement surface).
    pub kills_lifetime: u64,
    /// Lifetime leaks across every run this world has hosted (018 R29):
    /// the persistent counter the defense profile reads — a tick-local or
    /// wave-local read would price the planner on noise. Mirrored on the
    /// world row.
    pub leaks_lifetime: u32,
    /// The owned tech tree (018 R29): the profile's module cap reads the
    /// live cap — the data base plus the owned raises — so a maxed kit
    /// plans against the cap it actually has. Hydrated from the world row;
    /// the sim never buys, so it rides back unchanged.
    pub owned_techs: Vec<String>,
    /// Kills in the current wave only; resets when the wave number changes
    /// or a wave restarts (M1).
    pub wave_kills: u32,
    /// Credits the current wave's kills have already paid (018 D3). The
    /// wave's pool caps at budget/2; the counter survives a death restart
    /// (a re-attempt pays only the unearned remainder) and resets at the
    /// clear. Mirrored on the world row.
    pub wave_bounty_paid: f64,
    /// Live worlds carry NONE all wave (the planner drives the pressure);
    /// the rig hydrates its situation's preset.
    pub modifier: WaveModifier,
    /// Retired with the live elite rolls (018 D1); the column rides until
    /// P5.4 reshapes the wave row. Always 0.
    pub elites_spawned: u32,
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
    /// module readers.
    pub digest_salt: [u8; 32],
    /// Set by any fallback draw this run; cleared only by a `jev`-sourced
    /// answer landing (D4's degradation contract). The tick writes it back
    /// to `worlds.oracle_degraded`.
    pub oracle_degraded: bool,
    pub modules: Vec<ModuleUnit>,
    pub enemies: Vec<Enemy>,
    pub projectiles: Vec<Projectile>,
    pub beams: Vec<Beam>,
    pub stats: Stats,
}

impl SimState {
    /// A fresh world with its boot module. An unparseable program idles the
    /// module (and records the refusal) instead of panicking.
    ///
    /// The fixed-seed seam (006 D7): tests inject fixed 32-byte keys through
    /// it; production seeds come from the private `rng_secrets` row.
    pub fn new(config: SimConfig, key: [u8; 32], program_json: &str) -> Self {
        let mut state = SimState {
            config,
            tick_no: 0,
            integrity: INTEGRITY_MAX,
            resource: boot_resource(),
            wave: 1,
            highest_wave: 1,
            rng: Some(ChaCha12Rng::from_seed(key)),
            spawn_timer: config.spawn_interval,
            wave_timer: 0,
            plan: None,
            plan_dirty: false,
            plan_retired_wave: None,
            next_id: 1,
            next_module_id: 1,
            restarts: 0,
            kills_lifetime: 0,
            leaks_lifetime: 0,
            owned_techs: Content::shared().starting_kit(),
            wave_kills: 0,
            wave_bounty_paid: 0.0,
            modifier: config.modifier,
            elites_spawned: 0,
            decide_answers: HashMap::new(),
            decide_consumed: Vec::new(),
            decide_pends: Vec::new(),
            decide_fallbacks: Vec::new(),
            digest_salt: HEADLESS_DIGEST_SALT,
            oracle_degraded: false,
            modules: Vec::new(),
            enemies: Vec::new(),
            projectiles: Vec::new(),
            beams: Vec::new(),
            stats: Stats::default(),
        };
        let (x, y) = BOOT_MODULE_POS;
        let (mut rt, error) = compile_or_idle(program_json, x, y);
        rt.error = error;
        rt.module_id = state.next_module_id;
        state.modules.push(ModuleUnit { id: state.next_module_id, rt });
        state.next_module_id += 1;
        state
    }

    pub fn add_module(&mut self, x: f64, y: f64, program_json: &str) {
        let (mut rt, error) = compile_or_idle(program_json, x, y);
        rt.error = error;
        rt.module_id = self.next_module_id;
        self.modules.push(ModuleUnit { id: self.next_module_id, rt });
        self.next_module_id += 1;
    }

    /// The typed defense profile the wave AI reads at the boundary (014
    /// D8): module count, wired weapon families, peak program draw, cap,
    /// leaks/kills and loaded node types — the defense's shape, never the
    /// aiming policy. Crate-visible so the profile tests read it.
    pub(crate) fn defense_profile(&self) -> DefenseProfile {
        let content = Content::shared();
        let mut families: Vec<WeaponFamily> = Vec::new();
        let mut node_types: Vec<String> = Vec::new();
        let mut peak_energy = 0.0f64;
        for module in &self.modules {
            for node in module.rt.program.nodes.values() {
                if !node_types.iter().any(|k| k == node.key) {
                    node_types.push(node.key.to_owned());
                }
                if node.key == "flow.fire" || node.key == "value.lead" {
                    if let Some(crate::language::types::FieldValue::Str(w)) =
                        node.fields.get("projectile")
                    {
                        if let Some(weapon) = content.weapons.iter().find(|wp| &wp.id == w) {
                            if !families.contains(&weapon.family) {
                                families.push(weapon.family);
                            }
                        }
                    }
                }
            }
            // The active program's source JSON is the shape
            // `program_energy_draw` prices.
            if let Ok(program) =
                serde_json::from_str::<crate::language::types::Program>(&module.rt.program.source)
            {
                peak_energy = peak_energy.max(content.program_energy_draw(&program));
            }
        }
        node_types.sort();
        DefenseProfile {
            module_count: self.modules.len() as u32,
            families,
            peak_energy,
            // The live cap (018 R29): the data base plus the owned raises —
            // never the bare base.
            module_cap: module_cap(&self.owned_techs),
            // The persistent lifetime counter (018 R29), not a per-tick or
            // per-wave residue.
            leaks: self.leaks_lifetime,
            kills: self.wave_kills,
            integrity: self.integrity,
            node_types,
        }
    }

    /// Plan the current wave from the chain: one nonce draw, then the pure
    /// planner (018 D1). Chain draws spell the unparked field, so this runs
    /// outside the module loop only.
    fn plan_wave(&mut self) -> WavePlan {
        let nonce = self
            .rng
            .as_mut()
            .expect("chain drawn while parked — a module-loop draw would read an agent-known stream")
            .next_u64();
        let profile = self.defense_profile();
        let mut plan = plan_for(self.wave, &profile, nonce);
        plan.started_at = self.tick_no;
        plan
    }

    /// Advance the world by one 50 ms tick.
    pub fn step(&mut self) {
        self.tick_no += 1;

        // 1. Programs run. Modules tick in id order; each module reads the
        //    world as of its own turn and its effects land before the next
        //    module's interpreter runs — deterministic interleaving.
        self.modules.sort_by_key(|m| m.id);
        // The generator is not Copy: park it in a plain local for the module
        // loop — the field sits at None meanwhile, so an in-loop draw spelled
        // `self.rng` panics instead of silently reading a placeholder stream.
        let mut rng = self
            .rng
            .take()
            .expect("chain already parked — step must never reenter");
        for i in 0..self.modules.len() {
            let mut queue = SpawnQueue::default();
            {
                let SimState { modules, enemies, tick_no, resource, decide_answers, decide_consumed, digest_salt, .. } = self;
                let x = modules[i].rt.x;
                let y = modules[i].rt.y;
                let heading = modules[i].rt.heading;
                let target_mode = modules[i].rt.target_mode;
                let mut reader = ModuleReader {
                    enemies: &*enemies,
                    tick_no: *tick_no,
                    resource: *resource,
                    x,
                    y,
                    heading,
                    target_mode,
                    rng: &mut rng,
                    answers: decide_answers,
                    consumed: decide_consumed,
                    digest_salt: *digest_salt,
                };
                tick_runtime(&mut modules[i].rt, &mut reader, &mut queue);
            }
            let (x, y) = (self.modules[i].rt.x, self.modules[i].rt.y);
            self.apply_queue(x, y, &queue);
            // Oracle queue drain (006 P4c): captured requests and fallback
            // answers ride the spawn queue out of the interpreter; the
            // reducer turns them into rows.
            self.decide_pends.append(&mut queue.pends);
            self.decide_fallbacks.append(&mut queue.fallbacks);
            if queue.degraded {
                self.oracle_degraded = true;
            }
            // flow.move economy: wave-scaled charge, floored at what we hold.
            for _ in 0..queue.moves {
                let cost = move_cost(self.wave);
                self.resource -= self.resource.min(cost);
            }
        }
        self.rng = Some(rng);

        // 2. Wave spawns. Live worlds fire the boundary plan; the scorecard
        //    rig paces its archetype stream by the config interval.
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
            let pending: Vec<(f64, String, f64, f64)> = match self.plan.as_mut() {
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
                    // pending state.
                    let mut out = Vec::new();
                    for i in 0..plan.fired as usize {
                        let spawn = plan.spawns[i];
                        let rel = wave_tick - spawn.tick; // ≥ 1: fired on this tick or earlier
                        let squad = &Content::shared().squads[spawn.squad];
                        for member in &squad.members {
                            if member_delay_ticks(member.delay) + 1 == rel {
                                out.push((spawn.bearing, member.enemy.clone(), member.x, member.y));
                            }
                        }
                    }
                    out
                }
                None => Vec::new(),
            };
            for (bearing, enemy, mx, my) in pending {
                self.spawn_member(&enemy, bearing, mx, my);
            }
        } else {
            self.spawn_timer -= 1.0;
            if self.spawn_timer <= 0.0 {
                self.spawn_timer += self.config.spawn_interval_now();
                self.spawn_enemy();
            }
        }

        // 3. Enemies walk toward the tower; leaks hit integrity.
        let mut leaked_damage = 0.0;
        let mut leaks = 0u32;
        self.enemies.retain_mut(|e| {
            let d = dist(e.x, e.y, 0.0, 0.0);
            if d <= TOWER_RADIUS + e.r {
                leaked_damage += e.kind.leak_damage();
                leaks += 1;
                return false;
            }
            e.x -= e.x / d * e.speed;
            e.y -= e.y / d * e.speed;
            true
        });
        self.stats.leaks += leaks;
        self.leaks_lifetime += leaks;
        if self.config.integrity_enabled {
            self.integrity -= leaked_damage;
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
        //    and the field clears (018 R25: a fired spawn is not a
        //    delivered squad); a depleted tower re-plans the same wave
        //    with a fresh nonce (018 D1/D2).
        if self.config.waves_enabled {
            let death = self.config.integrity_enabled && self.integrity <= 0.0;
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
                // wallet, placements, programs and tree stay. The field
                // clears, the re-plan carries a fresh nonce; the clock
                // keeps running.
                self.restarts += 1;
                self.integrity = INTEGRITY_MAX;
                self.enemies.clear();
                self.projectiles.clear();
                self.beams.clear();
                self.wave_kills = 0; // the wave starts over — its kills do too
                // D3: the pool does NOT refill — the re-attempt pays only
                // the unearned remainder, so dying cannot farm the wave.
                self.elites_spawned = 0;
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
                    self.wave_bounty_paid = 0.0; // D3: the new wave's pool refills
                    self.plan = Some(self.plan_wave());
                    self.plan_dirty = true;
                }
            }
        }
    }

    /// Spawn one squad member: record stats, hitbox radius, formation
    /// offset walked in toward the tower at the spawn's rim bearing.
    fn spawn_member(&mut self, enemy_id: &str, bearing: f64, mx: f64, my: f64) {
        let record = Content::shared()
            .enemy(enemy_id)
            .unwrap_or_else(|| panic!("data/game: squad member {enemy_id} has no record"));
        let kind = EnemyKind::parse(enemy_id);
        let (x, y) = formation_position(bearing, mx, my);
        self.enemies.push(Enemy {
            id: self.next_id,
            kind,
            x,
            y,
            hp: record.hp,
            r: hitbox_radius(&record.hitbox),
            speed: record.speed,
            spawn_wave: self.wave,
            elite: false,
        });
        self.next_id += 1;
    }

    /// The scorecard rig's archetype spawn: the situation's pinned mix, a
    /// chain-drawn rim angle, record-ratio stats. Live worlds spawn squads
    /// from the plan instead.
    fn spawn_enemy(&mut self) {
        let wave = self.wave;
        let kind = match self.config.mix {
            Mix::ChaserOnly => EnemyKind::Chaser,
            Mix::SwarmOnly => EnemyKind::Swarm,
            Mix::TankOnly => EnemyKind::Tank,
            Mix::ShieldOnly => EnemyKind::Shield,
        };
        let angle = draw01(self.rng.as_mut().expect("chain drawn while parked — a module-loop draw would read an agent-known stream")) * std::f64::consts::TAU;
        let hp = self.config.hp_now() * kind.hp_mult();
        let speed = self.config.enemy_speed * kind.speed_mult() * self.modifier.speed_mult;
        self.enemies.push(Enemy {
            id: self.next_id,
            kind,
            x: angle.cos() * ARENA_RADIUS,
            y: angle.sin() * ARENA_RADIUS,
            hp,
            r: kind.radius(),
            speed,
            spawn_wave: wave,
            elite: false,
        });
        self.next_id += 1;
    }

    fn apply_queue(&mut self, x: f64, y: f64, queue: &SpawnQueue) {
        for (kind, heading) in &queue.spawns {
            self.stats.shots += 1;
            let rad = heading.to_radians();
            if *kind == "beam" {
                self.fire_beam(x, y, rad);
                continue;
            }
            let kind = if *kind == "shell" { ProjKind::Shell } else { ProjKind::Bolt };
            let (speed, dmg, splash, r, ttl) = match kind {
                ProjKind::Bolt => (BOLT_SPEED, BOLT_DMG, 0.0, BOLT_R, BOLT_TTL),
                ProjKind::Shell => (SHELL_SPEED, SHELL_DMG, SHELL_SPLASH, SHELL_R, SHELL_TTL),
            };
            self.projectiles.push(Projectile {
                id: self.next_id,
                kind,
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
    }

    /// Hitscan: first enemy along the ray within range and width.
    fn fire_beam(&mut self, x: f64, y: f64, rad: f64) {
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
        self.beams.push(Beam { id: self.next_id, x1: x, y1: y, x2: x + dx * end, y2: y + dy * end, ttl: BEAM_FX_TTL });
        self.next_id += 1;
        if let Some(i) = best {
            // 018 P2.1: the shield's authored front arc blocks beams. The
            // shield faces the tower (its approach); a beam approaching
            // inside `shieldArcDeg` splashes off — the tracer draws, no
            // damage lands, no hit is credited. Outside the arc the beam
            // lands like on any body.
            let blocked = self.enemies[i].kind == EnemyKind::Shield
                && {
                    let e = &self.enemies[i];
                    let arc = e.kind.record().shield_arc();
                    let d = dist(x, y, e.x, e.y).max(1e-9);
                    // approach: from the shield toward the beam's origin
                    let (ax, ay) = ((x - e.x) / d, (y - e.y) / d);
                    // facing: from the shield toward the tower
                    let m = dist(e.x, e.y, 0.0, 0.0).max(1e-9);
                    let (fx, fy) = (-e.x / m, -e.y / m);
                    let cos = (ax * fx + ay * fy).clamp(-1.0, 1.0);
                    // blocked ⟺ the approach sits within arc/2 of the facing
                    cos >= (arc * 0.5).to_radians().cos()
                };
            if !blocked {
                self.damage(i, BEAM_DMG);
            }
        }
    }

    /// Apply damage to enemy index; credit hits and kills. Crate-visible:
    /// the sim tests inject bodies and kill them directly.
    pub(crate) fn damage(&mut self, i: usize, dmg: f64) {
        self.stats.hits += 1;
        let e = &mut self.enemies[i];
        e.hp -= dmg;
        if e.hp <= 0.0 {
            let kind = e.kind;
            self.enemies.remove(i);
            self.credit_kill(kind);
        }
    }

    /// Kill bookkeeping: stats, lifetime + per-wave counters (M1), and the
    /// flat catalog bounty (018 D3): the record's bounty — points / 2, no
    /// wave multiplier — capped by the wave pool, so the wave pays out at
    /// most half its budget.
    fn credit_kill(&mut self, kind: EnemyKind) {
        self.stats.kills += 1;
        self.kills_lifetime += 1;
        self.wave_kills += 1;
        let bounty = kind.record().bounty;
        let pool = Content::shared().wave_payout_cap(self.wave);
        let pay = bounty.min((pool - self.wave_bounty_paid).max(0.0));
        self.wave_bounty_paid += pay;
        self.resource += pay;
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
                // the other indices valid.
                let mut dead: Vec<usize> = Vec::new();
                for (i, e) in self.enemies.iter().enumerate() {
                    if dist(e.x, e.y, p.x, p.y) <= p.splash + e.r {
                        dead.push(i);
                    }
                }
                for i in dead.into_iter().rev() {
                    self.stats.hits += 1;
                    self.enemies[i].hp -= p.dmg;
                }
                self.drain_dead();
            } else {
                self.damage(hit, p.dmg);
            }
        }
        self.projectiles = survivors;
    }

    /// Remove dead enemies (in index order), crediting kills and income.
    fn drain_dead(&mut self) {
        let mut i = 0;
        while i < self.enemies.len() {
            if self.enemies[i].hp <= 0.0 {
                let kind = self.enemies[i].kind;
                self.enemies.remove(i);
                self.credit_kill(kind);
            } else {
                i += 1;
            }
        }
    }
}

/// Compile a program for a module; on refusal, fall back to a minimal idle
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

// ---- per-module reader and spawn queue ----

#[derive(Default)]
struct SpawnQueue {
    spawns: Vec<(&'static str, f64)>,
    moves: u32,
    /// Decide requests captured this tick (006 P4): the reducer dedups by
    /// digest and writes the `decide_requests` rows.
    pends: Vec<DecisionRequest>,
    /// Fallback answers drawn on decide timeouts (D5: the draw consumed
    /// the stream; the reducer writes the public rows and raises the
    /// degraded bit).
    fallbacks: Vec<(String, DecisionAnswer)>,
    degraded: bool,
}

impl Host for SpawnQueue {
    fn spawn(&mut self, projectile: &'static str, heading_deg: f64) {
        self.spawns.push((projectile, wrap(heading_deg)));
    }
    fn charge_move(&mut self) {
        self.moves += 1;
    }
    fn pend_decision(&mut self, request: DecisionRequest) {
        self.pends.push(request);
    }
    fn fallback_decision(&mut self, digest: String, answer: DecisionAnswer) {
        self.fallbacks.push((digest, answer));
        self.degraded = true;
    }
}

/// Snapshot of a module's runtime context at the start of its tick. The
/// reader sees the world through it — enemies as of this module's turn,
/// position/heading/mode as of tick start.
struct ModuleReader<'a> {
    enemies: &'a [Enemy],
    tick_no: u64,
    resource: f64,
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

impl<'a> ModuleReader<'a> {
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

impl WorldReader for ModuleReader<'_> {
    fn heading(&self) -> f64 {
        self.heading
    }

    fn bearing(&self) -> f64 {
        match self.select() {
            Some(e) => wrap((e.y - self.y).atan2(e.x - self.x).to_degrees()),
            None => self.heading,
        }
    }

    /// Intercept bearing for the named projectile assuming constant enemy
    /// velocity — the generalized 2D solve of the prototype's lane form.
    fn lead_bearing(&mut self, projectile: &str) -> f64 {
        let Some(e) = self.select() else {
            return self.heading;
        };
        let e = *e;
        let direct = || wrap((e.y - self.y).atan2(e.x - self.x).to_degrees());
        if projectile == "beam" {
            return direct(); // instant, no lead
        }
        let (vx, vy) = ModuleReader::enemy_velocity(&e);
        let s = if projectile == "shell" { SHELL_SPEED } else { BOLT_SPEED };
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

    fn distance(&mut self) -> f64 {
        match self.select() {
            Some(e) => sanitize(dist(e.x, e.y, self.x, self.y)),
            None => sanitize(f64::INFINITY), // clamps to NUM_CAP: gates read false
        }
    }

    fn count(&self) -> f64 {
        self.enemies.len() as f64
    }

    fn tick(&self) -> f64 {
        self.tick_no as f64
    }

    fn resource(&self) -> f64 {
        self.resource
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

// ---- scorecard harness ----

#[derive(Debug, Clone, PartialEq)]
pub struct ScenarioRow {
    pub program: &'static str,
    pub situation: &'static str,
    pub spawned: u32,
    pub killed: u32,
    pub leaked: u32,
    pub shots: u32,
    pub hits: u32,
    pub first_kill_tick: Option<u64>,
    pub error: Option<String>,
}

/// Run one program across one situation for `ticks` ticks with a fixed seed.
/// Wave advance and integrity restart are disabled (scoring mode), matching
/// the prototype harness semantics.
pub fn run_scenario(
    program: &'static str,
    program_json: &str,
    situation_name: &'static str,
    ticks: u32,
    seed: u64,
) -> ScenarioRow {
    let mut state = SimState::new(situation(situation_name), expand_key_u64(seed), program_json);
    for _ in 0..ticks {
        state.step();
    }
    let spawned = state.stats.kills + state.stats.leaks + state.enemies.len() as u32;
    ScenarioRow {
        program,
        situation: situation_name,
        spawned,
        killed: state.stats.kills,
        leaked: state.stats.leaks,
        shots: state.stats.shots,
        hits: state.stats.hits,
        first_kill_tick: state.stats.first_kill_tick,
        error: state.modules.first().and_then(|m| m.rt.error.clone()),
    }
}

/// Compile a program with a context, used by tests and the reducer path.
pub fn compiled(program_json: &str) -> Result<CompiledProgram, String> {
    compile(program_json).map_err(|errors| {
        errors.iter().map(|e| e.to_string()).collect::<Vec<_>>().join("; ")
    })
}
