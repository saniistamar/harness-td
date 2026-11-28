// The shell's message union. The browser is a read-only spectator: the
// union carries the SDK connection, the change feed, the stale heartbeat,
// a mounted process's death report, the timers, and the reading navigation.
// No edit, push, placement or library message exists.

import { Schema } from "effect";
import { defineMessageUnion } from "foldkit/message";

// ---- payload schemas ----

/** One event off the ring: the feed ships the events since the model's
 *  cursor with every qualifying transaction. `enemyKind` carries the
 *  actor's archetype — the enemy's record id, empty for a module. */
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

/** One journal row off the store: the two voices share the table — a
 *  system kind or `agent` prose. No AI voice, no reason row. */
export const JournalEntryRow = Schema.Struct({
	id: Schema.Number,
	tick: Schema.Number,
	kind: Schema.String,
	text: Schema.String,
});
export type JournalEntryRow = typeof JournalEntryRow.Type;

/** One wave split: the wave, the tick it cleared on, and the run ordinal +
 *  restart count as of the clear. */
export const WaveSplitRow = Schema.Struct({
	id: Schema.Number,
	run: Schema.Number,
	wave: Schema.Number,
	clearTick: Schema.Number,
	restarts: Schema.Number,
});
export type WaveSplitRow = typeof WaveSplitRow.Type;

/** The wave's boundary roll, verbatim off the waveStates singleton. */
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

/** One roster entry: the module's id and place, its program state, and the
 *  reading fields the board, roster, inspector and ledger draw. The values
 *  are projections of the module row — no program text rides the model. */
const HudRosterEntryRow = Schema.Struct({
	id: Schema.Number,
	x: Schema.Number,
	y: Schema.Number,
	targetMode: Schema.String,
	restarting: Schema.Boolean,
	program: Schema.Literals(["live", "staged", "idle"]),
	/** The latest load attempt was refused (024 D7): a row state, never a
	 *  fourth program state — the old program still runs. */
	refused: Schema.Boolean,
	/** The committed program's draw on the shared energy pool. */
	draw: Schema.Number,
	/** A staged program's reservation. */
	pendingDraw: Schema.Number,
	/** The committed program's JSON byte count (the 65,536 cap). */
	bytes: Schema.Number,
	/** The in-flight frame's ticks left (`frame_ticks`), the ledger's live read. */
	frameTicks: Schema.Number,
	/** The live branch: the executing node and the weapon/mode in force. */
	currentNode: Schema.String,
	frameWeapon: Schema.String,
	frameMode: Schema.String,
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
	highest: Schema.Number,
	incomePerMin: Schema.NullOr(Schema.Number),
	degraded: Schema.Boolean,
	stale: Schema.Boolean,
	restarts: Schema.Number,
	elapsedTicks: Schema.Number,
	runOrdinal: Schema.Number,
	budget: Schema.NullOr(Schema.Number),
	slots: Schema.NullOr(Schema.Number),
	slotReady: Schema.Array(Schema.Number),
	ownedTechs: Schema.Array(Schema.String),
	energy: Schema.Struct({
		live: Schema.Number,
		reserved: Schema.Number,
		cap: Schema.Number,
	}),
});
export type HudSummaryRow = typeof HudSummaryRow.Type;

/** The reading screens: the board, the module inspector, the full journal,
 *  the full tech tree. */
export const Screen = Schema.Literals([
	"board",
	"inspector",
	"journal",
	"tree",
]);
export type Screen = typeof Screen.Type;

// MESSAGE

export const Message = defineMessageUnion({
	// The SDK connection's events.
	Connected: { identity: Schema.String },
	Reconnected: { identity: Schema.String },
	Disconnected: { reason: Schema.String },
	FailedSubscription: { reason: Schema.String },
	Applied: {},
	CannotReach: { reason: Schema.String },
	ReleasedGameConnection: {},

	// The change feed: one message per qualifying transaction.
	GotGameChange: {
		summary: HudSummaryRow,
		events: Schema.Array(GameEventRow),
		journal: Schema.optional(Schema.Array(JournalEntryRow)),
		splits: Schema.optional(Schema.Array(WaveSplitRow)),
	},

	// The stale heartbeat: the stale flag is a time predicate.
	StaleChanged: { stale: Schema.Boolean },

	// A mounted process died.
	ProcessDied: { name: Schema.String },

	// The timers: each completion carries what it timed, so a stale beat
	// cannot clear a younger banner.
	CompletedBannerHold: { main: Schema.String, sub: Schema.String },
	CompletedLossFlashHold: {},
	CompletedArrivalArmHold: {},

	// The reader.
	Navigated: { screen: Screen },
	SelectedModule: { id: Schema.Number },
	SelectedTreeNode: { id: Schema.String },
	// The rail's program preview: hover/focus names the module whose program
	// the strip shows; the selection still owns the click-through door.
	PreviewModule: { id: Schema.Number },
	ClearPreview: {},
	// The arena's upward channel keeps its read-only click; nothing is
	// armed, so the shell ignores it.
	ClickedRing: { angle: Schema.Number },
});
export type Message = typeof Message.Type;
