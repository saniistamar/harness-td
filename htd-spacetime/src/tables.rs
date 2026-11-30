//! SpacetimeDB tables. Clients subscribe to all of them (public); the tick
//! reducer writes only what changed — entities that moved or died.
//!
//! Every world-scoped row carries its world's `identity` key: the future
//! master partitions per-player worlds by it. Entity ids are sim-assigned
//! (`world.next_id` / `world.next_tower_id`), not `#[auto_inc]`, so the
//! sim's id space round-trips through the rows without colliding with any
//! database sequence.

use spacetimedb::{Identity, ScheduleAt, SpacetimeType, table};

/// The session phase (027 D4): `pregame` waits for the roster — no tick, no
/// wave plan, joins open; `running` ticks. `start()` flips it; only a fresh
/// appliance returns to pregame (a reset stays running, R10/R32).
#[derive(Debug, Clone, Copy, PartialEq, Eq, SpacetimeType)]
pub enum SessionPhase {
    Pregame,
    Running,
}

/// One row per world. `identity` is the partition key.
#[table(accessor = worlds, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct World {
    #[primary_key]
    pub identity: Identity,
    pub health: f64,
    /// The session phase (027 D4): init boots pregame; `start()` flips it.
    pub phase: SessionPhase,
    /// The run's stored kill-reward rate (027 R28): computed at `start()`
    /// from the roster via the economy table, read by the kill and ceiling
    /// paths. A mid-run `economy.json` edit cannot re-price a running game.
    pub rate: f64,
    /// The next player id (027 R33): `join` mints from this counter — the
    /// roster churns off the hidden chain's diet.
    pub next_player_id: u32,
    pub wave: u32,
    pub highest_wave: u32,
    pub tick_no: u64,
    pub next_id: u64,
    pub next_tower_id: u32,
    /// The stopwatch's zero (019 D5/P5.1): the tick the run started on.
    /// Elapsed is `tick_no − run_start_tick`; init and `reset_world` start
    /// a run, and the tick counter advances only on simulated ticks, so
    /// pauses are excluded by construction.
    pub run_start_tick: u64,
    /// The run ordinal (019 D5/P5.2): init issues 1, `reset_world`
    /// increments; the run and split rows key on it.
    pub run_ordinal: u64,
    /// Last run of the scheduled tick — P7's "world froze" evidence and the
    /// gap guard's reference point.
    pub last_tick_at: spacetimedb::Timestamp,
    /// Resumed-after-pause ticks that reset the wave clock instead of
    /// attempting catch-up (gap guard, see `world::PAUSE_GAP_SECS`).
    pub pause_skips: u64,
    /// Wave restarts on depleted health (R12: wave restarts, progress kept).
    pub restarts: u64,
    /// Lifetime kills this world has paid out (M1 measurement surface).
    pub kills: u64,
    /// Lifetime leaks this world has hosted (019 R29): the persistent
    /// counter the wave AI's defense profile reads. Additive and
    /// client-blind until the bindings regenerate (019 R21).
    pub leaks: u32,
    /// Kills in the current wave; resets when the wave changes (M1).
    pub wave_kills: u32,
    /// Degraded oracle (006 D4): set when any decide timed out to a
    /// fallback draw, cleared when a `jev`-sourced answer lands. The HUD's
    /// degraded chip reads it.
    pub oracle_degraded: bool,
}

/// One row per player (027 D4/D6): the roster. `id` mints from the world's
/// `next_player_id` counter and `colour` from the manifest palette without
/// replacement (R33/R34) — never `rng_secrets`. The purse fields seed the
/// rows (walletStart, manifest caps, tier counters, the per-wave paid
/// counter); the ledgers flows move them (027 D6/R12/R15/R16/R28/R29).
#[table(accessor = players, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct Player {
    #[primary_key]
    pub id: u32,
    #[index(btree)]
    pub identity: Identity,
    /// The palette slot the join minted from (R34: without replacement).
    pub palette_index: u32,
    /// The name the join carried — unique on the roster (R11).
    pub name: String,
    /// `#rrggbb` from the data-authored pool (R34).
    pub colour: String,
    /// The credits purse: `walletStart` at mint (D6).
    pub credits: f64,
    /// The energy cap: the manifest base at mint (D6).
    pub energy_cap: u32,
    /// The live draw sum charged against the cap (D6's allocation).
    pub energy_used: f64,
    /// The tower cap: the manifest base at mint (D6).
    pub tower_cap: u32,
    /// The energy-cap ladder's held tier count (D8; 0 at mint).
    pub energy_tier: u32,
    /// The tower-cap ladder's held tier count (D8; 0 at mint).
    pub tower_tier: u32,
    /// Credits this player's kills have already paid this wave (D6): the
    /// per-wave ceiling `(budget/2) × rate` caps this counter; it resets
    /// when the wave restarts on death or clears (R16).
    pub wave_paid: f64,
}

/// The join code row (027 D3/R3) — one per world, PRIVATE: no client can
/// subscribe or read it, and the TS codegen filters it out (the
/// `rng_secrets` mechanism). The host's loopback procedure `set_join_code`
/// (system token) mints or re-mints it; every player reducer and `join`
/// compares against it. Empty until the host sets it — nothing joins
/// before the appliance claims the code at boot.
#[table(accessor = session_secrets, private)]
#[derive(Debug, Clone, PartialEq)]
pub struct SessionSecret {
    #[primary_key]
    pub identity: Identity,
    /// The join code exactly as the host minted it; compared verbatim.
    pub code: String,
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
/// `world::WaveModifier` (the pure sim keeps no spacetime types — the
/// reducer owns the row mirror). The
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
    /// NONE live — the planner drives the pressure; nothing rolls presets.
    pub modifier: WaveModifier,
    /// Retired with the live elite rolls (019 D1). Always 0.
    pub elites_spawned: u32,
    /// The live wave's budget `P(w)` from the data ladder (019 P5.4) — the
    /// board's budget readout. Leftover budget is lost, never carried.
    pub budget: u32,
    /// The live wave's slot count `S(w)`.
    pub slots: u32,
    /// Each slot's next ready tick, wave-relative (019 P5.4) — the board's
    /// slot refill marks say when a spawn can happen, never what. Derived
    /// from the private plan row's fired prefix: slot `s` first readies at
    /// `⌊s·X/S⌋` after the boundary and refills `X` after every fire; a
    /// death re-plan resets the marks with the attempt.
    pub slot_ready: Vec<u32>,
    /// The live wave's boss flag (027 D9/R35): the enabling datum the UI
    /// renders. Mirrors the private plan row's flag — the modifier itself
    /// never rides a public row until a carrier walks on the field (R19).
    pub boss: bool,
}

/// One planned spawn of the wave plan (019 D1): squad, slot, wave-relative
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

/// One planned carrier (027 D9): the flat member slot it lands on — the
/// wave's squads in fire order, each member counted in authored order —
/// and the pool index it carries. The row-layer mirror of
/// `world::CarrierPick`.
#[derive(Debug, Clone, Copy, PartialEq, SpacetimeType)]
pub struct CarrierPick {
    pub member: u32,
    pub boss: u8,
}

/// The wave AI's private arrangement (019 D1/P2.3), one row per wave: the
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
    /// The boss flag (027 D9/R35): the enabling datum — true on the boss
    /// cadence. The modifier itself never rides this or any public row
    /// until a carrier is on the field (R19); the UI renders the flag from
    /// the public wave-state mirror.
    pub boss: bool,
    /// The wave's carriers: flat member slots with their pool indices
    /// (027 D9), picked by the nonce (R30: a re-plan re-rolls them).
    pub carriers: Vec<CarrierPick>,
    /// How many of the ordered spawns have fired.
    pub fired: u32,
    /// The spawn-cap health multiplier (1 until the plan hits the cap).
    pub hp_scale: f64,
}

/// One fired spawn of a wave plan, PUBLIC (019 D1/P2.3): a spawn becomes a
/// public row the moment the lane fires it — the plan's public trace, in
/// fire order. A death re-plan retires the dead attempt's rows; the feed
/// (019 D6, P5) carries the restart history.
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

/// One row per run (019 D5/P5.2): init issues run 1, `reset_world` starts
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
    /// The roster size in force when the run started (027 R23) — splits
    /// compare within a roster size.
    pub roster: u32,
    /// The kill-reward rate in force when the run started (027 R23/R28).
    pub rate: f64,
}

/// A per-wave split (019 D5/P5.2): the wave and the tick it cleared on,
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

/// One feed row (024 D13, 027 D11): the two voices share one table, and the
/// feed spectates the player. Every row carries an `actor` — the system (0)
/// or the player id — and structured `details`: `key: value` pairs joined
/// with `· `. **Player** — `load_accepted`, `load_refused`, `place`,
/// `remove`, `purchase`, `reset`, and the posted prose (`agent`).
/// **World** — `leak`, `core_death` (folded: the death and its restart
/// count in one row), `wave_clear` (the clear's details carry the split,
/// R36; the text carries the wave's squad composition). **Session** —
/// `join`, `start`. Movement is telemetry and writes no row. No spawn row,
/// no AI voice, no reason. The voice stays derivable from `kind` alone
/// (D11) — the actor never changes it. Capped at 256 rows per world; the
/// oldest drops.
#[table(accessor = feed, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct FeedRow {
    #[primary_key]
    #[auto_inc]
    pub id: u64,
    #[index(btree)]
    pub identity: Identity,
    /// The sim tick the row landed on.
    pub tick: u64,
    /// A system kind, or `agent` for posted prose.
    pub kind: String,
    /// The author (027 D11): 0 is the system voice, otherwise the player
    /// id — ids mint from 1 (R33), so 0 is never a player.
    pub actor: u32,
    pub text: String,
    /// The row's facts (027 R19): `key: value` pairs joined with `· `;
    /// empty on prose rows — the prose carries itself.
    pub details: String,
    /// The player's comment attached to the action (or the prose itself
    /// on `agent` rows). Empty on world rows.
    pub note: String,
    /// The arena anchor the comment points at, when one was given.
    pub anchor_x: Option<f64>,
    pub anchor_y: Option<f64>,
}

/// The public read surface over `data/game/` (019 P5.4): one catalog table
/// per collection (the nine data files), one row per record — `id` is the
/// record's id key (a fixed key for the singleton files) and `json` is the
/// record in the file's exact serde shape. The rows are authored data
/// seeded at init; the hand-written schema under `data/schema/` stays the
/// shape authority, and the JSON round-trips through the same parse the
/// sim runs.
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

/// One boss pool entry (027 D9/R35): the pool row the enemy row's index
/// resolves against. `id` is the entry's kind (`hp`, `armour`, `resist`).
#[table(accessor = catalog_bosses, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct CatalogBoss {
    #[primary_key]
    pub id: String,
    #[index(btree)]
    pub identity: Identity,
    pub json: String,
}

/// A deployed tower: position, heading, the active program, the staged hot
/// swap, and the interpreter frame (current node + captured inputs).
#[table(accessor = towers, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct Tower {
    #[primary_key]
    pub id: u32,
    #[index(btree)]
    pub identity: Identity,
    /// The owning player's id (027 D3/R12): set at placement, re-owned by
    /// a cross-player mutating act. The purses and caps price against it.
    pub owner: u32,
    /// The placement price paid (027 R15): `remove_tower` refunds it in
    /// full — the rising count-based price cannot be recomputed later.
    pub placed_cost: f64,
    /// Kills and damage credited to this tower (027 R27), attributed to
    /// its owner's contribution.
    pub kills: u32,
    pub damage: f64,
    pub x: f64,
    pub y: f64,
    pub heading: f64,
    /// Target context for bearing/lead/distance: nearest | strongest | advanced.
    pub target_mode: String,
    /// The active program JSON; empty string = idle tower.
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
    /// `value.decision` (the target_mode precedent — tower-local context).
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
    /// The boss pool index this body carries (027 D9/R35) — the row is
    /// where the modifier first becomes public, when the carrier is on the
    /// field (R19). The tint and the magnitude resolve from the pool entry
    /// (catalog/snapshot) and the spawn wave. None on a plain body.
    pub boss: Option<u8>,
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
    /// The tower that fired this projectile (027 R27): kills and damage
    /// its impacts land are credited to the tower's counters and owner.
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

/// Hitscan beam tracers for the renderer.
#[table(accessor = beams, public)]
#[derive(Debug, Clone, PartialEq)]
pub struct Beam {
    #[primary_key]
    pub id: u64,
    #[index(btree)]
    pub identity: Identity,
    /// The firing tower (cosmetics read it; gameplay does not).
    pub tower: u32,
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

// ---- the oracle queue (006 P4c/D4): the sim's only egress ----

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
    pub tower_id: u32,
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
    /// sha256 over (tower id, node id, kind, state, options) — the dedup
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
/// number. Mirrors the sim's `DecisionAnswer` (the row layer owns the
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
