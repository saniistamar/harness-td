// The shell's message union (008 P6.3). One union carries the whole shell:
// the SDK connection's events (D17) plus cannot-reach (R6), the change
// feed's per-transaction message (P6.2), a mounted process's death report
// (R4), the editor's program hand-off and the command results (P6.4), and
// the timers' completions — timers are commands inside their scope.
//
// The payload schemas live here because commands and the feed construct
// these messages and the model echoes several of them verbatim. Their
// shapes mirror the game tree's projections (game/projections/hud.ts, the
// event ring of game/schema.ts) and net/refusals' parsed Refusal — the
// shell never widens what those surfaces already answer.

import { Schema } from "effect";
import { defineMessageUnion } from "foldkit/message";

// ---- payload schemas ----

/** One library entry the editor process mirrors into the model (008 P9.3):
 *  the render data only — names and stamps. The saved programs themselves
 *  never ride the model (the draft and the library live in the editor
 *  process; the model carries what the view draws). */
export const LibraryEntryRow = Schema.Struct({
	name: Schema.String,
	savedAt: Schema.Number,
});
export type LibraryEntryRow = typeof LibraryEntryRow.Type;

/** One parsed server refusal (W4): shaped E_* codes are validation
 *  refusals, transport failures ride raw with an empty code. */
export const RefusalRow = Schema.Struct({
	code: Schema.String,
	text: Schema.String,
	node: Schema.optional(Schema.String),
	validation: Schema.Boolean,
});
export type RefusalRow = typeof RefusalRow.Type;

/** One event off the ring (the ring is declared by 008 P5.2; P5.4 is the
 *  read side): the feed ships the events since the model's cursor with
 *  every qualifying transaction. `enemyKind` carries the actor's
 *  archetype — the enemy's `kind`, empty for a module. `integrityDelta`
 *  is the carrying burst's tower-integrity change (008 P8: the arena's
 *  leak beat fires on it; the Board ignores it). */
export const GameEventRow = Schema.Struct({
	seq: Schema.Number,
	kind: Schema.String,
	id: Schema.String,
	enemyKind: Schema.String,
	x: Schema.Number,
	y: Schema.Number,
	tick: Schema.Number,
	at: Schema.Number,
	integrityDelta: Schema.Number,
});
export type GameEventRow = typeof GameEventRow.Type;

/** One journal row off the store (018 D6, P6.3): the two voices share the
 *  table — a system kind (`load_accepted`, `load_refused`, `place`,
 *  `move`, `remove`, `purchase`, `leak`, `tower_death`, `wave_restart`,
 *  `wave_clear`) or `agent` prose. No AI voice, no reason row. */
export const JournalEntryRow = Schema.Struct({
	id: Schema.Number,
	tick: Schema.Number,
	kind: Schema.String,
	text: Schema.String,
});
export type JournalEntryRow = typeof JournalEntryRow.Type;

/** One wave split (018 D5, P6.3): the wave, the tick it cleared on (the
 *  split), and the run ordinal + restart count as of the clear — the
 *  wave's own deaths are the difference against the previous split. */
export const WaveSplitRow = Schema.Struct({
	id: Schema.Number,
	run: Schema.Number,
	wave: Schema.Number,
	clearTick: Schema.Number,
	restarts: Schema.Number,
});
export type WaveSplitRow = typeof WaveSplitRow.Type;

/** The HUD summary the feed recomputes per transaction — the shell's only
 *  window into the game database (008 D2). The Board's fields ride beside
 *  the P5 shape: the roster's program state, the world's highest wave, and
 *  the W14 income window the feed keeps (008 P7.3); 018 P6 extends it with
 *  the run clock, the wave marks, the owned tree and the energy pool. */

/** The wave's boundary roll, verbatim off the waveStates singleton (the
 *  binding's WaveModifier shape). The roll grammar reads its tag and
 *  multipliers (game/grammar.ts). */
export const HudModifierRow = Schema.Struct({
	event: Schema.Struct({
		tag: Schema.Literals(["None", "Surge", "Armored", "Swarm"]),
	}),
	spawnIntervalMult: Schema.Number,
	hpMult: Schema.Number,
	speedMult: Schema.Number,
	mixShift: Schema.Array(Schema.Number),
	elites: Schema.Boolean,
});
export type HudModifierRow = typeof HudModifierRow.Type;

/** One roster entry: the module's id and place, plus its program state —
 *  staged outranks live (a staged swap is the newer fact), an idle module
 *  announces itself. The Board's roster cell folds on exactly this change. */
const HudRosterEntryRow = Schema.Struct({
	id: Schema.Number,
	x: Schema.Number,
	y: Schema.Number,
	targetMode: Schema.String,
	restarting: Schema.Boolean,
	program: Schema.Literals(["live", "staged", "idle"]),
});

export const HudSummaryRow = Schema.Struct({
	wave: Schema.Number,
	tick: Schema.Number,
	modifier: Schema.NullOr(HudModifierRow),
	roster: Schema.Array(HudRosterEntryRow),
	counters: Schema.Struct({
		integrity: Schema.Number,
		resource: Schema.Number,
		kills: Schema.Number,
		waveKills: Schema.Number,
	}),
	/** The world's highest wave (the counter row the Board carries). */
	highest: Schema.Number,
	/** W14: the rolling 30 s resource inflow, per minute — null until the
	 *  window holds a gain (the honest "—" renders instead). */
	incomePerMin: Schema.NullOr(Schema.Number),
	degraded: Schema.Boolean,
	stale: Schema.Boolean,
	restarts: Schema.Number,
	/** The stopwatch (018 D5/P6.2): ticks since the run row's zero. */
	elapsedTicks: Schema.Number,
	/** The live run ordinal (the splits key on it). */
	runOrdinal: Schema.Number,
	/** The live wave's budget and slots (the board's readouts) — null
	 *  until a wave row lands. */
	budget: Schema.NullOr(Schema.Number),
	slots: Schema.NullOr(Schema.Number),
	/** Each slot's next ready tick, wave-relative — when a spawn can
	 *  happen, never what. */
	slotReady: Schema.Array(Schema.Number),
	/** The owned tree ids (018 P3.2). */
	ownedTechs: Schema.Array(Schema.String),
	/** The shared energy pool (018 P6.5): allocation vs cap. */
	energy: Schema.Struct({
		live: Schema.Number,
		reserved: Schema.Number,
		cap: Schema.Number,
	}),
});
export type HudSummaryRow = typeof HudSummaryRow.Type;

// MESSAGE

export const Message = defineMessageUnion({
	// The SDK connection's events, mapped in shell/connection.ts (D17).
	Connected: { identity: Schema.String },
	Reconnected: { identity: Schema.String },
	Disconnected: { reason: Schema.String },
	FailedSubscription: { reason: Schema.String },
	Applied: {},
	// R6: the SDK never retries a failed first connection — its connectError
	// lands here, distinct from transport-stale.
	CannotReach: { reason: Schema.String },
	ReleasedGameConnection: {},

	// The change feed (P6.2): one message per qualifying transaction. The
	// journal and split arrays ride cursor-incremental (P6.3): rows past the
	// model's cursors, ascending — absent when nothing new (the optional
	// fields keep the payload light at the 20 Hz cadence).
	GotGameChange: {
		summary: HudSummaryRow,
		events: Schema.Array(GameEventRow),
		journal: Schema.optional(Schema.Array(JournalEntryRow)),
		splits: Schema.optional(Schema.Array(WaveSplitRow)),
	},

	// The stale heartbeat (D7): the stale flag is a time predicate, so it is
	// re-evaluated on a timer and shipped only on flips — the plate moves
	// even when no transaction arrives.
	StaleChanged: { stale: Schema.Boolean },

	// A mounted process died (R4): the shell shows a plate naming it.
	ProcessDied: { name: Schema.String },

	// The editor process (P9.3, R7): ProgramChanged replaces the P6.4
	// EditedProgram — the mount emits it after its own validation (W5 stays
	// inside the editor), carrying the program once per valid edit. The
	// debounce carries it to the settle completion, the settle completion
	// into PushProgram. The model holds no draft.
	ProgramChanged: { programJson: Schema.String },
	CompletedCancelSettlePush: { programJson: Schema.String },
	CompletedPushSettle: { programJson: Schema.String },

	// The workspace's controls (P9.4): the shelf and the arena rail speak
	// upward; the update answers through commands (R7's downward channel).
	SelectedExample: { name: Schema.String },
	RequestedSave: { name: Schema.String },
	RequestedPlace: { mode: Schema.Literals(["click", "auto"]) },
	RequestedRemove: {},
	RequestedReset: {},
	RequestedAddNode: { typeKey: Schema.String },
	RequestedClearProgram: {},
	RequestedLibraryLoad: { name: Schema.String },
	RequestedLibraryRemove: { name: Schema.String },
	SaveNameChanged: { name: Schema.String },
	// The editor process mirrors its library's render data after any
	// mutation (save, remove) and once at mount.
	LibraryChanged: { entries: Schema.Array(LibraryEntryRow) },

	// Command results (P6.4): success, refusal, failure per command.
	SucceededPushProgram: {},
	RefusedPushProgram: { refusals: Schema.Array(RefusalRow) },
	FailedPushProgram: { reason: Schema.String },
	SucceededPlaceModule: {},
	RefusedPlaceModule: { refusals: Schema.Array(RefusalRow) },
	FailedPlaceModule: { reason: Schema.String },
	SucceededRemoveModule: {},
	RefusedRemoveModule: { refusals: Schema.Array(RefusalRow) },
	FailedRemoveModule: { reason: Schema.String },
	SucceededResetWorld: {},
	RefusedResetWorld: { refusals: Schema.Array(RefusalRow) },
	FailedResetWorld: { reason: Schema.String },

	// The timers (P6.3): each completion carries what it timed, so a stale
	// beat cannot clear a younger banner or toast.
	CompletedBannerHold: { main: Schema.String, sub: Schema.String },
	CompletedToastHold: { refusals: Schema.Array(RefusalRow) },
	CompletedLossFlashHold: {},
	// The arrival arm expires: an applied batch with zero changed rows fires
	// no GotGameChange to consume the arm, so the hold clears it.
	CompletedArrivalArmHold: {},

	// The user.
	ClickedPlay: {},
	ClickedSpectate: {},
	SelectedModule: { id: Schema.Number },
	// The arena's upward channel (008 P8.2, R7): a ring click while
	// placement is armed, carrying the click's angle from the tower in
	// radians — the shell composes the PlaceModule call on the place ring.
	ClickedRing: { angle: Schema.Number },
	// The downward channel's completions (R7): ArmPlacement/ClearPlacement
	// report their dispatch; the model's `placing` flag is the truth.
	CompletedPlacementArm: {},
	CompletedPlacementClear: {},
	// The editor channel's completions (P9.3, R7): each dispatch reports;
	// the editor's own DOM (its status rail, its draft) is the truth the
	// dispatch lands on.
	CompletedEditorStatus: {},
	CompletedEditorLoad: {},
	CompletedEditorAdd: {},
	CompletedEditorClear: {},
	CompletedEditorSave: {},
	CompletedEditorForget: {},
});
export type Message = typeof Message.Type;
