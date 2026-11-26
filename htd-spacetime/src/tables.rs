//! SpacetimeDB tables. Clients subscribe to all of them (public); the tick
//! reducer writes only what changed — entities that moved or died.
//!
//! Every world-scoped row carries its world's `identity` key: the future
//! master partitions per-player worlds by it. Entity ids are core-assigned
//! (`world.next_id` / `world.next_module_id`), not `#[auto_inc]`, so the
//! sim's id space round-trips through the rows without colliding with any
//! database sequence.

use spacetimedb::{Identity, ScheduleAt, SpacetimeType, table};

/// One row per world. `identity` is the partition key.
#[table(accessor = worlds, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct World {
    #[primary_key]
    pub identity: Identity,
    pub integrity: f64,
    pub resource: f64,
    pub wave: u32,
    pub highest_wave: u32,
    pub tick_no: u64,
    pub next_id: u64,
    pub next_module_id: u32,
    /// Wave 1 curve params (live defaults; the master may tune per world).
    pub spawn_interval: f64,
    pub enemy_hp: f64,
    pub enemy_speed: f64,
    /// Last run of the scheduled tick — P7's "world froze" evidence and the
    /// gap guard's reference point.
    pub last_tick_at: spacetimedb::Timestamp,
    /// Resumed-after-pause ticks that reset the wave clock instead of
    /// attempting catch-up (gap guard, see `world::PAUSE_GAP_SECS`).
    pub pause_skips: u64,
    /// Wave restarts on depleted integrity (R12: wave restarts, progress kept).
    pub restarts: u64,
    /// Lifetime kills this world has paid out (M1 measurement surface).
    pub kills: u64,
    /// Kills in the current wave; resets when the wave changes (M1).
    pub wave_kills: u32,
    /// Ticks left in the current wave window; updated per tick (M1) — the
    /// HUD's wave timer bar.
    pub wave_ticks_left: u32,
}

/// The hidden randomness key (006 D1) — one row per world, PRIVATE: no
/// client can subscribe, read, or predict it, and the TS codegen filters it
/// out. `init` stores the keyed seed; every tick draws 32 fresh bytes from
/// the generator and stores them back as the next seed (forward chain —
/// state never repeats across ticks).
///
/// The seed is a `Vec<u8>` of exactly 32 bytes: fixed-size `[u8; 32]` has no
/// `SpacetimeType` impl on the pinned version, so the column rides the
/// growing-array form and the 32-byte invariant is enforced at every touch.
#[table(accessor = rng_secrets, private)]
#[derive(Debug, Clone, PartialEq)]
pub struct RngSecret {
    #[primary_key]
    pub identity: Identity,
    /// ChaCha12 seed for the next tick: 32 bytes, exactly.
    pub seed: Vec<u8>,
}

/// The boundary rolls of the wave in progress (006 D2), mirrored from
/// `world::WaveModifier` (the pure core keeps no spacetime types — the
/// reducer converts in `wave_modifier_row` / `wave_modifier_core`). The
/// elite *stats* are deliberately absent: they roll at spawn time, so the
/// boundary view announces only the flag.
#[derive(Debug, Clone, PartialEq, SpacetimeType)]
pub enum WaveEvent {
    None,
    Surge,
    Armored,
    Swarm,
}

#[derive(Debug, Clone, PartialEq, SpacetimeType)]
pub struct WaveModifier {
    pub event: WaveEvent,
    pub spawn_interval_mult: f64,
    pub hp_mult: f64,
    pub speed_mult: f64,
    /// Mix::Wave band-edge shifts; fixed-size arrays have no SpacetimeType
    /// impl on the pinned version, so the three slots ride a Vec (trailing
    /// slots unused where a band has fewer edges: wave ≤2 leaves all three
    /// 0.0, waves 3–4 leave slots 1–2).
    pub mix_shift: Vec<f64>,
    pub elites: bool,
}

/// Per-world wave pacing.
#[table(accessor = wave_states, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct WaveState {
    #[primary_key]
    pub identity: Identity,
    pub spawn_timer: f64,
    pub wave_timer: u32,
    /// The wave in progress' boundary rolls, written at the boundary tick —
    /// before the wave's first spawn.
    pub modifier: WaveModifier,
    /// Elites already spawned in the current wave attempt (the elite cap);
    /// survives enemy deaths so the cap holds across the wave.
    pub elites_spawned: u32,
}

/// A defense module: position, heading, the active program, the staged hot
/// swap, and the interpreter frame (current node + captured inputs).
#[table(accessor = modules, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct Module {
    #[primary_key]
    pub id: u32,
    #[index(btree)]
    pub identity: Identity,
    pub x: f64,
    pub y: f64,
    pub heading: f64,
    /// Target context for bearing/lead/distance: nearest | strongest | advanced.
    pub target_mode: String,
    /// The active program JSON; empty string = idle module.
    pub program_json: String,
    /// Staged hot swap (validated at push time); empty string = none.
    pub pending_json: String,
    /// Frame: current node id ("" = none), ticks left, captured inputs.
    pub frame_node: String,
    pub frame_key: String,
    pub frame_ticks: u32,
    pub frame_deg: f64,
    pub frame_t: f64,
    pub frame_cond: bool,
    pub frame_projectile: String,
    pub frame_mode: String,
    pub frame_tx: f64,
    pub frame_ty: f64,
    /// Dead-end idle flag.
    pub restarting: bool,
    /// JSON array of node ids whose `flow.init` fired this load.
    pub latch: String,
    /// The executing-node highlight ("" when idle).
    pub current_node: String,
}

#[table(accessor = enemies, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct Enemy {
    #[primary_key]
    pub id: u64,
    #[index(btree)]
    pub identity: Identity,
    /// chaser | swarm | tank | shield
    pub kind: String,
    /// The wave this enemy spawned in (M2): the client prices max HP from it.
    pub spawn_wave: u32,
    pub x: f64,
    pub y: f64,
    pub hp: f64,
    pub r: f64,
    pub speed: f64,
    /// Elite spawn (006 D2): hp/speed on this row are the elite's rolled
    /// stats — never announced at the wave boundary.
    pub elite: bool,
}

#[table(accessor = projectiles, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct Projectile {
    #[primary_key]
    pub id: u64,
    #[index(btree)]
    pub identity: Identity,
    /// bolt | shell
    pub kind: String,
    pub x: f64,
    pub y: f64,
    pub vx: f64,
    pub vy: f64,
    pub dmg: f64,
    pub splash: f64,
    pub r: f64,
    pub ttl: u32,
}

/// Hitscan beam tracers for the renderer.
#[table(accessor = beams, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct Beam {
    #[primary_key]
    pub id: u64,
    #[index(btree)]
    pub identity: Identity,
    pub x1: f64,
    pub y1: f64,
    pub x2: f64,
    pub y2: f64,
    pub ttl: u32,
}

/// The 50 ms tick schedule, one row per world.
#[table(accessor = tick_schedule, scheduled(crate::reducers::tick))]
#[derive(Debug, Clone, PartialEq)]
pub struct TickSchedule {
    #[primary_key]
    #[auto_inc]
    pub scheduled_id: u64,
    #[index(btree)]
    pub identity: Identity,
    pub scheduled_at: ScheduleAt,
}
