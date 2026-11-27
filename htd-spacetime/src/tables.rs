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
    /// Retired curve params (018 P2.5: the wave reads data/game/waves.json);
    /// the columns ride until the P6 web cutover drops them with their
    /// readers (kept additive through P5 per 018 R21).
    pub spawn_interval: f64,
    pub enemy_hp: f64,
    pub enemy_speed: f64,
    /// The stopwatch's zero (018 D5/P5.1): the tick the run started on.
    /// Elapsed is `tick_no − run_start_tick`; init and `reset_world` start
    /// a run, and the tick counter advances only on simulated ticks, so
    /// pauses are excluded by construction.
    pub run_start_tick: u64,
    /// The run ordinal (018 D5/P5.2): init issues 1, `reset_world`
    /// increments; the run and split rows key on it.
    pub run_ordinal: u64,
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
    /// Lifetime leaks this world has hosted (018 R29): the persistent
    /// counter the wave AI's defense profile reads. Additive and
    /// client-blind until the bindings regenerate (018 R21).
    pub leaks: u32,
    /// Kills in the current wave; resets when the wave changes (M1).
    pub wave_kills: u32,
    /// Credits this wave's kills have already paid (018 D3). The wave's
    /// pool caps at budget/2; the counter survives a death restart and
    /// resets at the clear.
    pub wave_bounty_paid: f64,
    /// The owned tech tree (018 P3.2): the starting kit at boot, purchases
    /// appended, repeatable ladder tiers as repeated ids. Persists across
    /// wave clears and death restarts; a reset restores the kit.
    pub owned_techs: Vec<String>,
    /// Retired with the fixed wave window (018 P2.5); rides until the P6
    /// web cutover drops it with its readers. Always 0.
    pub wave_ticks_left: u32,
    /// Degraded oracle (006 D4): set when any decide timed out to a
    /// fallback draw, cleared when a `jev`-sourced answer lands. The HUD's
    /// degraded chip reads it.
    pub oracle_degraded: bool,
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
    /// The decide digest salt (006 R3): 32 bytes, set once at init from the
    /// publish-timestamp stream — its job is uniqueness (unlinking digests
    /// across republishes), not secrecy, but it shares this private row
    /// with the chain key so subscribers never see it. `rotate_seed` never
    /// touches it: digests stay stable across rotations.
    pub digest_salt: Vec<u8>,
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
    /// The rig's spawn timer (live spawns ride the plan); always 0 live.
    pub spawn_timer: f64,
    /// Retired with the fixed wave window (018 P2.5); rides until the P6
    /// web cutover drops it with its readers. Always 0.
    pub wave_timer: u32,
    /// NONE live — the planner drives the pressure; the rig's pinned
    /// presets surface here in scorecard worlds only.
    pub modifier: WaveModifier,
    /// Retired with the live elite rolls (018 D1). Always 0.
    pub elites_spawned: u32,
    /// The live wave's budget `P(w)` from the data ladder (018 P5.4) — the
    /// board's budget readout. Leftover budget is lost, never carried.
    pub budget: u32,
    /// The live wave's slot count `S(w)`.
    pub slots: u32,
    /// Each slot's next ready tick, wave-relative (018 P5.4) — the board's
    /// slot refill marks say when a spawn can happen, never what. Derived
    /// from the private plan row's fired prefix: slot `s` first readies at
    /// `⌊s·X/S⌋` after the boundary and refills `X` after every fire; a
    /// death re-plan resets the marks with the attempt.
    pub slot_ready: Vec<u32>,
}

/// One planned spawn of the wave plan (018 D1): squad, slot, wave-relative
/// tick and rim bearing. The row-layer mirror of `world::PlannedSpawn` (the
/// squad rides its catalog id).
#[derive(Debug, Clone, PartialEq, SpacetimeType)]
pub struct PlanSpawn {
    /// Wave-relative tick the squad fires on.
    pub tick: u32,
    /// The slot the spawn spends.
    pub slot: u32,
    /// The squad's catalog id.
    pub squad: String,
    /// Rim bearing in radians.
    pub bearing: f64,
}

/// The wave AI's private arrangement (018 D1/P2.3), one row per wave: the
/// ordered spawns with tick/slot/squad/bearing, the nonce that seeded the
/// tie-breaks, pair and bearings, the boundary tick the wave-relative plan
/// ticks count from, and how many of the ordered spawns have fired. PRIVATE:
/// the plan is hidden until each spawn fires; the reducer hydrates it for
/// the tick and writes it back on change.
#[table(accessor = wave_plans, private)]
#[derive(Debug, Clone, PartialEq)]
pub struct WavePlan {
    #[primary_key]
    #[auto_inc]
    pub id: u64,
    #[index(btree)]
    pub identity: Identity,
    /// The wave this row arranges.
    pub wave: u32,
    /// The tick the plan was made on (the boundary; a death re-plan moves
    /// it — the plan's ticks count from here).
    pub started_at: u64,
    /// Seeds the tie-breaks, the pair and the bearings.
    pub nonce: u64,
    /// The ordered spawns (fire order).
    pub spawns: Vec<PlanSpawn>,
    /// How many of the ordered spawns have fired.
    pub fired: u32,
}

/// One fired spawn of a wave plan, PUBLIC (018 D1/P2.3): a spawn becomes a
/// public row the moment the lane fires it — the plan's public trace, in
/// fire order. A death re-plan retires the dead attempt's rows; the journal
/// (018 D6, P5) carries the restart history.
#[table(accessor = wave_spawns, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct WaveSpawn {
    #[primary_key]
    #[auto_inc]
    pub id: u64,
    #[index(btree)]
    pub identity: Identity,
    pub wave: u32,
    /// The spawn's index in the plan's fire order.
    pub index: u32,
    /// The wave-relative tick it fired on.
    pub tick: u32,
    /// The slot the spawn spent.
    pub slot: u32,
    /// The squad's catalog id.
    pub squad: String,
    /// The rim bearing the squad walked in at (radians).
    pub bearing: f64,
}

/// One row per run (018 D5/P5.2): init issues run 1, `reset_world` starts
/// the next — the world row's `run_ordinal` is this table's key. The row
/// carries the stopwatch's zero and the live restart count (the tick
/// updates it on every death; a run's row freezes at its final count when
/// the next run starts).
#[table(accessor = runs, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct Run {
    /// The run ordinal (1-based).
    #[primary_key]
    pub id: u64,
    #[index(btree)]
    pub identity: Identity,
    /// The tick the run started on (`elapsed = tick − run_start_tick`).
    pub run_start_tick: u64,
    /// Wave restarts (deaths) this run has taken.
    pub restarts: u64,
}

/// A per-wave split (018 D5/P5.2): the wave and the tick it cleared on,
/// keyed on the run ordinal so a reset's new run never collides with the
/// old run's waves. `restarts` is the run's restart count as of the clear —
/// the wave's own death count is the difference against the previous
/// split's (or 0 at the run's first wave).
#[table(accessor = wave_splits, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct WaveSplit {
    #[primary_key]
    #[auto_inc]
    pub id: u64,
    #[index(btree)]
    pub identity: Identity,
    /// The run ordinal this split belongs to.
    pub run: u64,
    pub wave: u32,
    /// The sim tick the wave cleared on (the split).
    pub clear_tick: u64,
    /// The run's restart count as of this clear.
    pub restarts: u64,
}

/// One journal row (018 D6/P5.3): the two voices share the table. System
/// rows carry a kind from the ten-row set — `load_accepted`,
/// `load_refused`, `place`, `move`, `remove`, `purchase`, `leak`,
/// `tower_death`, `wave_restart`, `wave_clear` (the clear's text carries
/// the split and the wave's squad composition). Agent prose arrives through
/// `post_journal` with kind `agent`. No spawn row, no AI voice, no reason.
/// Capped at 256 rows per world; the oldest drops.
#[table(accessor = journal, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct JournalRow {
    #[primary_key]
    #[auto_inc]
    pub id: u64,
    #[index(btree)]
    pub identity: Identity,
    /// The sim tick the row landed on.
    pub tick: u64,
    /// A system kind, or `agent` for posted prose.
    pub kind: String,
    pub text: String,
}

/// The public read surface over `data/game/` (018 P5.4): one catalog table
/// per collection (the nine data files), one row per record — `id` is the
/// record's id key (a fixed key for the singleton files) and `json` is the
/// record in the file's exact serde shape. The rows are authored data
/// seeded at init; the hand-written schema under `data/schema/` stays the
/// shape authority, and the JSON round-trips through the same parse the
/// module runs.
#[table(accessor = catalog_manifest, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct CatalogManifest {
    /// The fixed singleton key `"manifest"`.
    #[primary_key]
    pub id: String,
    #[index(btree)]
    pub identity: Identity,
    pub json: String,
}

#[table(accessor = catalog_enemies, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct CatalogEnemy {
    /// The enemy record's id.
    #[primary_key]
    pub id: String,
    #[index(btree)]
    pub identity: Identity,
    pub json: String,
}

#[table(accessor = catalog_squads, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct CatalogSquad {
    /// The squad record's id.
    #[primary_key]
    pub id: String,
    #[index(btree)]
    pub identity: Identity,
    pub json: String,
}

#[table(accessor = catalog_weapons, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct CatalogWeapon {
    /// The weapon record's id.
    #[primary_key]
    pub id: String,
    #[index(btree)]
    pub identity: Identity,
    pub json: String,
}

#[table(accessor = catalog_tech_tree, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct CatalogTech {
    /// The tech node's id.
    #[primary_key]
    pub id: String,
    #[index(btree)]
    pub identity: Identity,
    pub json: String,
}

#[table(accessor = catalog_waves, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct CatalogWave {
    /// The fixed singleton key `"waves"`.
    #[primary_key]
    pub id: String,
    #[index(btree)]
    pub identity: Identity,
    pub json: String,
}

#[table(accessor = catalog_economy, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct CatalogEconomy {
    /// The fixed singleton key `"economy"`.
    #[primary_key]
    pub id: String,
    #[index(btree)]
    pub identity: Identity,
    pub json: String,
}

#[table(accessor = catalog_nodes, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct CatalogNode {
    /// The node def's registry key.
    #[primary_key]
    pub id: String,
    #[index(btree)]
    pub identity: Identity,
    pub json: String,
}

#[table(accessor = catalog_scorecard, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct CatalogScorecard {
    /// The fixed singleton key `"scorecard"`.
    #[primary_key]
    pub id: String,
    #[index(btree)]
    pub identity: Identity,
    pub json: String,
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
    /// The frame's captured weapon id (`frame_weapon` — R40's rename landed
    /// with the P5.6 bindings).
    pub frame_weapon: String,
    pub frame_mode: String,
    pub frame_tx: f64,
    pub frame_ty: f64,
    /// Decide frames persist their poll state (006 P4): the request digest
    /// the frame polls on (survives ticks and hot-swap carry) and the
    /// ticks spent pending (the 200-tick timeout clock).
    pub frame_digest: String,
    pub frame_occupied: u32,
    /// The last consumed `decide.score` answer, exposed through
    /// `value.decision` (the target_mode precedent — module-local context).
    pub decision: f64,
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

// ---- the oracle queue (006 P4c/D4): the module's only egress ----

/// A pending oracle question, one per decide capture that found no live
/// unanswered row with its digest. PRIVATE: state strings stay off the
/// wire; the system runner reads them through `pending_jobs`.
#[table(accessor = decide_requests, private)]
#[derive(Debug, Clone, PartialEq)]
pub struct DecideRequest {
    #[primary_key]
    #[auto_inc]
    pub id: u64,
    #[index(btree)]
    pub identity: Identity,
    pub module_id: u32,
    pub node_id: String,
    /// noul | choice | score.
    pub question_kind: String,
    /// The captured value pins, serialized in declared-pin order.
    pub state: String,
    pub instructions: String,
    pub options: Vec<String>,
    /// `decide.score` scale bounds — the runner's job payload carries them
    /// (the row is their only carrier between capture and drain).
    pub min: f64,
    pub max: f64,
    /// sha256 over (module id, node id, kind, state, options) — the dedup
    /// key. Unique: a re-ask of an answered question replaces its row.
    #[unique]
    pub digest: String,
    /// The tick the question was captured on.
    pub requested_at: u64,
    /// The runner drained it (`pending_jobs`).
    pub dispatched: bool,
    /// An answer landed (`submit_answer`).
    pub answered: bool,
    pub created_at: spacetimedb::Timestamp,
    /// created_at + the queue TTL; the tick reaps rows past it.
    pub timeout_at: spacetimedb::Timestamp,
}

/// An answer kind: noul answers bool, choice an option index, score a
/// number. Mirrors the core's `DecisionAnswer` (the row layer owns the
/// spacetime type).
#[derive(Debug, Clone, Copy, PartialEq, SpacetimeType)]
pub enum DecideAnswerTag {
    Bool(bool),
    Index(u32),
    Num(f64),
}

/// A landed oracle answer. PUBLIC by design: agents may read answers —
/// there is no state string here and none may ever be added. Consumed rows
/// linger until the TTL reaps them (answer provenance stays visible in the
/// data; D4's model-drift receipt).
#[table(accessor = decide_answers, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct DecideAnswer {
    #[primary_key]
    #[auto_inc]
    pub id: u64,
    #[index(btree)]
    pub identity: Identity,
    #[index(btree)]
    pub digest: String,
    pub answer: DecideAnswerTag,
    /// jev | fallback — where this answer came from.
    pub source: String,
    /// The model string that produced it ("" for fallback draws).
    pub model: String,
    pub created_at: spacetimedb::Timestamp,
    /// A frame consumed it during a tick's writes; the tick's ingest never
    /// reads it again.
    pub consumed: bool,
}

/// The system role's claim (006 D6/R1): one row, the sha256 of the token
/// the claimer deposited. PRIVATE — owner SQL can read private tables, so
/// the raw token never sits in a row. Fixed-size `[u8; 32]` has no
/// `SpacetimeType` impl on the pinned version, so the hash rides a
/// `Vec<u8>` whose 32-byte invariant is enforced at every touch (the
/// `rng_secrets.seed` precedent). `reset_world` never touches this row —
/// the claim survives resets (carries 002 R19).
#[table(accessor = system_auth, private)]
#[derive(Debug, Clone, PartialEq)]
pub struct SystemAuth {
    #[primary_key]
    pub id: u32,
    /// sha256(token): exactly 32 bytes.
    pub token_hash: Vec<u8>,
    pub created_at: spacetimedb::Timestamp,
}
