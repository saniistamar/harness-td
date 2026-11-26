//! The world simulation core: circular arena, tower at center, waves,
//! chaser/swarm/tank/shield archetypes, projectiles, modules, economy.
//!
//! Pure over plain structs — no spacetime types. The tick reducer hydrates a
//! `SimState` from the table rows, steps one tick, and writes back; the
//! scorecard harness drives the same `step` headlessly for thousands of ticks.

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
/// Wave 1 baseline pace: one enemy every 40 ticks (2 s).
pub const BASE_SPAWN_INTERVAL: f64 = 40.0;
/// Wave 1 baseline chaser HP.
pub const BASE_ENEMY_HP: f64 = 3.0;
/// Wave 1 baseline chaser speed (units per tick; 0.8 = 16 u/s — a wave-1
/// chaser reaches the tower in ~50 s, inside the 60 s wave, so the naive
/// boot defense visibly bleeds: M6).
pub const BASE_ENEMY_SPEED: f64 = 0.8;
/// Spawn rate and HP scale by 1.30 per wave number (M4: the 1.15 curve never
/// re-breaks a competent defense in-window).
pub const WAVE_SCALE: f64 = 1.30;
/// Spawn interval never drops below this many ticks.
pub const MIN_SPAWN_INTERVAL: f64 = 2.0;
/// Wave-boundary pacing jitter band (006 D2): interval, HP and speed each
/// multiply by U(1−W, 1+W) — three draws at the boundary.
pub const WAVE_JITTER: f64 = 0.15;
/// Waves fire a named event roughly one wave in three; when one fires the
/// kind is equal-weight among surge / armored / swarm.
pub const WAVE_EVENT_P: f64 = 1.0 / 3.0;
/// Mix::Wave band edges shift by at most this many probability points at
/// the boundary (clamped to [0, 1], edges kept ordered).
pub const WAVE_MIX_SHIFT: f64 = 0.1;
/// Elite waves: the flag can roll from this wave on, ~20% per wave.
pub const WAVE_ELITE_FROM: u32 = 6;
pub const WAVE_ELITE_P: f64 = 0.2;
/// Elite policy — TUNABLE (006 P3): on an elite wave each spawn rolls
/// ~1-in-12 (`ELITE_SPAWN_P`) to be an elite, capped at
/// `ELITE_CAP_PER_WAVE` per wave; an elite is the rolled archetype with
/// HP ×U(1.5, 2.5) and speed ×U(1.1, 1.4). The stats roll at spawn time
/// from the hidden chain — they are never announced at the boundary.
pub const ELITE_SPAWN_P: f64 = 1.0 / 12.0;
pub const ELITE_CAP_PER_WAVE: u32 = 4;
pub const ELITE_HP_MULT: (f64, f64) = (1.5, 2.5);
pub const ELITE_SPEED_MULT: (f64, f64) = (1.1, 1.4);
/// A wave runs this long before advancing (60 s at 20 Hz).
pub const WAVE_DURATION_TICKS: u32 = 1200;
/// Tower integrity; a depleted tower restarts the wave.
pub const INTEGRITY_MAX: f64 = 100.0;
/// Modules per world.
pub const MODULE_CAP: usize = 4;
/// A wall gap between ticks longer than this many seconds is a pause (a
/// sprite pause resumed): the resumed tick resets the wave clock to a full
/// window instead of playing catch-up, and `world.pause_skips` counts it.
pub const PAUSE_GAP_SECS: u64 = 5;
/// Placement cost: rises with the module count already placed.
pub fn place_cost(existing: usize) -> f64 {
    10.0 * 2f64.powi(existing as i32)
}
/// Move cost: rises with the wave number.
pub fn move_cost(wave: u32) -> f64 {
    1.0 + ((wave as f64 - 1.0) / 3.0).floor()
}
/// Kill reward (M5): kind base × (1 + ⌊(wave−1)/2⌋) — wave 1–2 pays base,
/// wave 3–4 pays double, and so on. Camping early waves visibly underpays.
pub fn kill_value(kind: EnemyKind, wave: u32) -> f64 {
    kind.value() * (1.0 + ((wave.max(1) - 1) / 2) as f64)
}
/// Boot resource: covers two placements at wave 1 costs.
pub const BOOT_RESOURCE: f64 = 30.0;
/// Where the boot module stands: east of the tower. Every enemy approach
/// path passes within 200 units of this point — the sweep disc covers the
/// whole rim (closest approach to (200,0) on any path is 200·|sin φ| ≤ 200).
pub const BOOT_MODULE_POS: (f64, f64) = (200.0, 0.0);
/// The headless runs' digest salt (006 R3): production worlds hydrate the
/// per-world salt from the private `rng_secrets` row; the pure core's
/// fixed-seam default pins one salt so headless digests stay stable.
pub const HEADLESS_DIGEST_SALT: [u8; 32] = [0; 32];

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
    /// Wave-8+ elite: high HP and BEAM-immune (M3). Beams splash off it —
    /// the stock beam-primary defense fails and shells become load-bearing.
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
    /// HP as a ratio of the wave's effective base HP (crate-visible so the
    /// tests can price expected rows).
    pub(crate) fn hp_mult(self) -> f64 {
        match self {
            EnemyKind::Chaser => 1.0,
            EnemyKind::Swarm => 0.5,
            EnemyKind::Tank => 3.0,
            EnemyKind::Shield => 8.0,
        }
    }
    /// Speed as a ratio of the world's baseline enemy speed (crate-visible
    /// so the tests can price expected rows).
    pub(crate) fn speed_mult(self) -> f64 {
        match self {
            EnemyKind::Chaser => 1.0,
            EnemyKind::Swarm => 5.0 / 3.0,
            EnemyKind::Tank => 2.0 / 3.0,
            EnemyKind::Shield => 0.5,
        }
    }
    fn radius(self) -> f64 {
        match self {
            EnemyKind::Chaser => 10.0,
            EnemyKind::Swarm => 7.0,
            EnemyKind::Tank => 14.0,
            EnemyKind::Shield => 16.0,
        }
    }
    /// Damage to the tower on leak.
    fn leak_damage(self) -> f64 {
        match self {
            EnemyKind::Chaser => 5.0,
            EnemyKind::Swarm => 3.0,
            EnemyKind::Tank => 10.0,
            EnemyKind::Shield => 15.0,
        }
    }
    /// Resource granted on kill, before the wave scaling (M5).
    fn value(self) -> f64 {
        match self {
            EnemyKind::Chaser | EnemyKind::Swarm => 1.0,
            EnemyKind::Tank => 3.0,
            EnemyKind::Shield => 2.0,
        }
    }
    /// M3: beams deal 0 to shields — the forced-adaptation hook.
    fn beam_immune(self) -> bool {
        self == EnemyKind::Shield
    }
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

/// A named wave event rolled at the boundary (006 D2). Hidden until it
/// happens, announced on the wave_states row before the wave's first spawn.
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

impl WaveEvent {
    /// The event's multipliers stacked on the pacing jitter (and thus on
    /// top of WAVE_SCALE, which stays beneath both).
    fn interval_mult(self) -> f64 {
        match self {
            WaveEvent::Surge => 1.6,
            _ => 1.0,
        }
    }
    fn hp_mult(self) -> f64 {
        match self {
            WaveEvent::Armored => 1.4,
            WaveEvent::Swarm => 0.6,
            _ => 1.0,
        }
    }
    fn speed_mult(self) -> f64 {
        match self {
            WaveEvent::Armored => 0.75,
            WaveEvent::Swarm => 1.3,
            _ => 1.0,
        }
    }
}

/// One wave's boundary rolls (006 D2), drawn from the hidden chain in a
/// fixed order after the module loop restores the field: three pacing
/// jitters (interval, HP, speed — each ×U(0.85, 1.15)), the event pair
/// (~1-in-3 fires; equal weight among surge/armored/swarm), one Mix::Wave
/// band-edge shift per edge the new wave's band uses, and — from wave 6 —
/// the elite flag. Multipliers stack on WAVE_SCALE; elite stats never
/// appear here — they roll at spawn (see the ELITE_* policy constants).
/// The reducer publishes the struct on the wave_states row at the boundary
/// tick; the scorecard situations pin exact multipliers from it — the two
/// event-nominal pins and the two envelope worst-case pins.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct WaveModifier {
    pub event: WaveEvent,
    /// Interval, HP and speed multipliers: jitter ×U(0.85, 1.15) × the
    /// event's multiplier (1.0 where the event leaves a path alone).
    pub spawn_interval_mult: f64,
    pub hp_mult: f64,
    pub speed_mult: f64,
    /// Mix::Wave band-edge shifts in probability points, one draw per edge
    /// the wave's band uses (waves 3–4 use [0], 5–7 [0..2], 8+ all three);
    /// unused entries stay 0.0. Spawn resolves base + shift per edge.
    pub mix_shift: [f64; 3],
    /// The wave carries elites — per-spawn stats roll at spawn time.
    pub elites: bool,
}

impl WaveModifier {
    /// No rolls yet: boot wave 1, resets, and scorecard situations without
    /// a preset — every multiplier neutral.
    pub const NONE: Self = Self {
        event: WaveEvent::None,
        spawn_interval_mult: 1.0,
        hp_mult: 1.0,
        speed_mult: 1.0,
        mix_shift: [0.0; 3],
        elites: false,
    };
    /// The surge event's nominal rolls, pinned exactly for the scorecard:
    /// interval ×1.6, everything else neutral. Mid-band, not the envelope —
    /// the live surge spans interval ×[1.36, 1.84] once jitter composes.
    pub const SURGE: Self = Self {
        event: WaveEvent::Surge,
        spawn_interval_mult: 1.6,
        hp_mult: 1.0,
        speed_mult: 1.0,
        mix_shift: [0.0; 3],
        elites: false,
    };
    /// The armored event's nominal rolls, pinned exactly for the scorecard:
    /// HP ×1.4, speed ×0.75. Mid-band — the live armored spans HP
    /// ×[1.19, 1.61] / speed ×[0.6375, 0.8625] once jitter composes.
    pub const ARMORED: Self = Self {
        event: WaveEvent::Armored,
        spawn_interval_mult: 1.0,
        hp_mult: 1.4,
        speed_mult: 0.75,
        mix_shift: [0.0; 3],
        elites: false,
    };
    /// The surge envelope worst case, pinned exactly for the scorecard: the
    /// event's interval ×1.6 composed with the adverse interval-jitter edge
    /// ×0.85 → ×1.36, the fastest rate the live surge can roll.
    pub const SURGE_WORST: Self = Self {
        event: WaveEvent::Surge,
        spawn_interval_mult: 0.85 * 1.6, // 1.36
        hp_mult: 1.0,
        speed_mult: 1.0,
        mix_shift: [0.0; 3],
        elites: false,
    };
    /// The armored envelope worst case, pinned exactly for the scorecard:
    /// the event's HP ×1.4 / speed ×0.75 composed with the adverse
    /// HP-and-speed jitter edge ×1.15 → HP ×1.61, speed ×0.8625. Pacing
    /// stays neutral, like the live armored roll.
    pub const ARMORED_WORST: Self = Self {
        event: WaveEvent::Armored,
        spawn_interval_mult: 1.0,
        hp_mult: 1.15 * 1.4, // 1.61
        speed_mult: 1.15 * 0.75, // 0.8625
        mix_shift: [0.0; 3],
        elites: false,
    };
}

/// The Mix::Wave progression curve's base band edges (M4/M3), ordered
/// [chaser|swarm, swarm|tank, tank|shield]; a band uses as many as it has.
/// The boundary shifts each edge by its `mix_shift` draw.
fn mix_edges_for_band(wave: u32) -> &'static [f64] {
    if wave <= 2 {
        &[]
    } else if wave <= 4 {
        &[0.6]
    } else if wave < 8 {
        &[0.45, 0.8]
    } else {
        &[0.4, 0.7, 0.9]
    }
}

/// Enemy archetype mix policy. `Wave` is the live progression curve; the
/// scorecard situations pin a single archetype like the prototype did.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mix {
    Wave,
    ChaserOnly,
    SwarmOnly,
    TankOnly,
    /// The M3 scorecard situation: shield-only spawns — beams deal 0.
    ShieldOnly,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SimConfig {
    /// Advance the wave number every WAVE_DURATION_TICKS.
    pub waves_enabled: bool,
    /// Depleted integrity restarts the wave (scorecard runs disable this to
    /// keep 3000-tick runs comparable, like the prototype's lives-free sim).
    pub integrity_enabled: bool,
    pub spawn_interval: f64,
    pub enemy_hp: f64,
    pub enemy_speed: f64,
    pub mix: Mix,
    /// Preset boundary rolls for the wave modifier paths (006 D7): the
    /// scorecard's nominal and envelope-worst-case situations pin exact
    /// multipliers; live worlds carry NONE here — their modifier rolls at
    /// the boundary onto the sim state, hydrated from the wave_states row.
    pub modifier: WaveModifier,
}

impl SimConfig {
    /// The live progression defaults.
    pub fn live() -> Self {
        SimConfig {
            waves_enabled: true,
            integrity_enabled: true,
            spawn_interval: BASE_SPAWN_INTERVAL,
            enemy_hp: BASE_ENEMY_HP,
            enemy_speed: BASE_ENEMY_SPEED,
            mix: Mix::Wave,
            modifier: WaveModifier::NONE,
        }
    }

    pub fn spawn_interval_at(&self, wave: u32) -> f64 {
        if !self.waves_enabled {
            return self.spawn_interval;
        }
        (self.spawn_interval / WAVE_SCALE.powi(wave as i32 - 1)).max(MIN_SPAWN_INTERVAL)
    }

    pub fn hp_at(&self, wave: u32) -> f64 {
        if !self.waves_enabled {
            return self.enemy_hp;
        }
        self.enemy_hp * WAVE_SCALE.powi(wave as i32 - 1)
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
    pub spawn_timer: f64,
    pub wave_timer: u32,
    pub next_id: u64,
    pub next_module_id: u32,
    /// Wave restarts on depleted integrity this run (R12 observability).
    pub restarts: u64,
    /// Lifetime kills across every wave this run (M1 measurement surface).
    pub kills_lifetime: u64,
    /// Kills in the current wave only; resets when the wave number changes
    /// or a wave restarts (M1).
    pub wave_kills: u32,
    /// The current wave's boundary rolls (006 D2): boot and scoring runs
    /// start at the config's preset (NONE or a pinned worst case); live
    /// worlds re-roll at every wave boundary and hydrate from the row.
    pub modifier: WaveModifier,
    /// Elites already spawned in the current wave attempt (elite cap);
    /// resets at the boundary and on an integrity restart, like wave_kills.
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
            resource: BOOT_RESOURCE,
            wave: 1,
            highest_wave: 1,
            rng: Some(ChaCha12Rng::from_seed(key)),
            spawn_timer: config.spawn_interval_at(1),
            wave_timer: WAVE_DURATION_TICKS,
            next_id: 1,
            next_module_id: 1,
            restarts: 0,
            kills_lifetime: 0,
            wave_kills: 0,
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

    /// The wave's effective spawn interval: the WAVE_SCALE curve × the
    /// boundary rolls, floored at MIN_SPAWN_INTERVAL.
    fn spawn_interval_now(&self, wave: u32) -> f64 {
        (self.config.spawn_interval_at(wave) * self.modifier.spawn_interval_mult)
            .max(MIN_SPAWN_INTERVAL)
    }

    /// The wave's effective base HP: the WAVE_SCALE curve × the boundary
    /// rolls (the kind's ratio applies on top at spawn).
    fn hp_now(&self, wave: u32) -> f64 {
        self.config.hp_at(wave) * self.modifier.hp_mult
    }

    /// The wave's effective speed for a kind: baseline × kind ratio × the
    /// boundary rolls.
    fn speed_now(&self, kind: EnemyKind) -> f64 {
        self.config.enemy_speed * kind.speed_mult() * self.modifier.speed_mult
    }

    /// The boundary rolls (006 D2) in fixed draw order: three pacing
    /// jitters, the event pair, one mix-edge shift per edge the new wave's
    /// band uses, then — from wave 6 — the elite flag. Runs in step() after
    /// the module loop restored the chain field, spelled like every chain
    /// draw: a module-loop draw would panic instead of reading a
    /// placeholder stream.
    fn roll_wave_modifier(&mut self, wave: u32) -> WaveModifier {
        let rng = self
            .rng
            .as_mut()
            .expect("chain drawn while parked — a module-loop draw would read an agent-known stream");
        let spawn_interval_mult = wave_jitter(rng);
        let hp_mult = wave_jitter(rng);
        let speed_mult = wave_jitter(rng);
        let event = if draw01(rng) < WAVE_EVENT_P {
            let pick = 3.0 * draw01(rng);
            if pick < 1.0 {
                WaveEvent::Surge
            } else if pick < 2.0 {
                WaveEvent::Armored
            } else {
                WaveEvent::Swarm
            }
        } else {
            WaveEvent::None
        };
        let mut mix_shift = [0.0; 3];
        for slot in mix_shift.iter_mut().take(mix_edges_for_band(wave).len()) {
            *slot = WAVE_MIX_SHIFT * (2.0 * draw01(rng) - 1.0);
        }
        let elites = wave >= WAVE_ELITE_FROM && draw01(rng) < WAVE_ELITE_P;
        WaveModifier {
            event,
            spawn_interval_mult: spawn_interval_mult * event.interval_mult(),
            hp_mult: hp_mult * event.hp_mult(),
            speed_mult: speed_mult * event.speed_mult(),
            mix_shift,
            elites,
        }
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

        // 2. Wave spawn.
        self.spawn_timer -= 1.0;
        if self.spawn_timer <= 0.0 {
            self.spawn_timer += self.spawn_interval_now(self.wave);
            self.spawn_enemy();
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

        // 6. Wave progression / restart.
        if self.config.waves_enabled {
            self.wave_timer -= 1;
            if self.wave_timer == 0 {
                self.wave += 1;
                self.highest_wave = self.highest_wave.max(self.wave);
                self.wave_timer = WAVE_DURATION_TICKS;
                // The boundary rolls (006 D2): the new wave's pacing jitter,
                // event, mix wobble and elite flag draw from the chain here,
                // after the module loop restored the field, and publish on
                // the wave_states row before the wave's first spawn. Elite
                // stats are not part of this — they roll at spawn time.
                self.modifier = self.roll_wave_modifier(self.wave);
                self.elites_spawned = 0;
                self.spawn_timer = self.spawn_interval_now(self.wave);
                self.wave_kills = 0; // M1: per-wave measurement resets on change
            }
        }
        if self.config.integrity_enabled && self.integrity <= 0.0 {
            // Wave restart: all progress KEPT (resources, modules, programs,
            // highest_wave); the wave number stays and the pressure resumes.
            // The boundary rolls stay — the same wave re-runs with its
            // announced modifier; only the elite quota starts over.
            self.restarts += 1;
            self.integrity = INTEGRITY_MAX;
            self.enemies.clear();
            self.projectiles.clear();
            self.beams.clear();
            self.spawn_timer = self.spawn_interval_now(self.wave);
            self.wave_timer = WAVE_DURATION_TICKS;
            self.wave_kills = 0; // the wave starts over — its kills do too
            self.elites_spawned = 0;
        }
    }

    fn spawn_enemy(&mut self) {
        // Draw order per spawn: kind roll (Mix::Wave), spawn angle, then —
        // elite waves only — the elite fire and its two stat draws. All from
        // the chain, in tick order.
        let wave = self.wave;
        let kind = match self.config.mix {
            Mix::ChaserOnly => EnemyKind::Chaser,
            Mix::SwarmOnly => EnemyKind::Swarm,
            Mix::TankOnly => EnemyKind::Tank,
            Mix::ShieldOnly => EnemyKind::Shield,
            Mix::Wave => {
                let r = draw01(self.rng.as_mut().expect("chain drawn while parked — a module-loop draw would read an agent-known stream"));
                // Band edges: base curve shifted by the boundary's mix
                // jitter, each clamped to [0, 1] and kept ordered.
                let mut edge = [0.0f64; 3];
                let mut prev = 0.0;
                for (i, base) in mix_edges_for_band(wave).iter().enumerate() {
                    let e = (base + self.modifier.mix_shift[i]).clamp(0.0, 1.0).max(prev);
                    edge[i] = e;
                    prev = e;
                }
                if wave <= 2 {
                    EnemyKind::Chaser
                } else if wave <= 4 {
                    if r < edge[0] {
                        EnemyKind::Chaser
                    } else {
                        EnemyKind::Swarm
                    }
                } else if wave < 8 {
                    if r < edge[0] {
                        EnemyKind::Chaser
                    } else if r < edge[1] {
                        EnemyKind::Swarm
                    } else {
                        EnemyKind::Tank
                    }
                    // M3: shields join from wave 8 — roughly one spawn in ten.
                } else if r < edge[0] {
                    EnemyKind::Chaser
                } else if r < edge[1] {
                    EnemyKind::Swarm
                } else if r < edge[2] {
                    EnemyKind::Tank
                } else {
                    EnemyKind::Shield
                }
            }
        };
        let angle = draw01(self.rng.as_mut().expect("chain drawn while parked — a module-loop draw would read an agent-known stream")) * std::f64::consts::TAU;
        let mut hp = self.hp_now(wave) * kind.hp_mult();
        let mut speed = self.speed_now(kind);
        // Elite stats roll at spawn (006 D2): the boundary announced only
        // the wave's elite flag. TUNABLE policy — see the ELITE_* constants.
        let mut elite = false;
        if self.modifier.elites
            && self.elites_spawned < ELITE_CAP_PER_WAVE
            && draw01(self.rng.as_mut().expect("chain drawn while parked — a module-loop draw would read an agent-known stream")) < ELITE_SPAWN_P
        {
            let rng = self
                .rng
                .as_mut()
                .expect("chain drawn while parked — a module-loop draw would read an agent-known stream");
            elite = true;
            self.elites_spawned += 1;
            hp *= ELITE_HP_MULT.0 + (ELITE_HP_MULT.1 - ELITE_HP_MULT.0) * draw01(rng);
            speed *= ELITE_SPEED_MULT.0 + (ELITE_SPEED_MULT.1 - ELITE_SPEED_MULT.0) * draw01(rng);
        }
        self.enemies.push(Enemy {
            id: self.next_id,
            kind,
            x: angle.cos() * ARENA_RADIUS,
            y: angle.sin() * ARENA_RADIUS,
            hp,
            r: kind.radius(),
            speed,
            spawn_wave: wave,
            elite,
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
            // M3: beams splash off shields — the tracer draws, no damage lands.
            if !self.enemies[i].kind.beam_immune() {
                self.damage(i, BEAM_DMG);
            }
        }
    }

    /// Apply damage to enemy index; credit hits and kills.
    fn damage(&mut self, i: usize, dmg: f64) {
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
    /// wave-scaled reward (M5).
    fn credit_kill(&mut self, kind: EnemyKind) {
        self.stats.kills += 1;
        self.kills_lifetime += 1;
        self.wave_kills += 1;
        self.resource += kill_value(kind, self.wave);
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

/// One pacing-jitter draw: U(1−WAVE_JITTER, 1+WAVE_JITTER) — the boundary
/// rolls three of these (interval, HP, speed).
fn wave_jitter(rng: &mut ChaCha12Rng) -> f64 {
    1.0 - WAVE_JITTER + 2.0 * WAVE_JITTER * draw01(rng)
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
