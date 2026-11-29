// The shell's message union. The browser is a spectator: the union carries
// the SDK connection, the change feed, the stale heartbeat, a mounted
// process's death report, the timers, the reading navigation, the
// selection, and the one mutation — the pregame start (027 D5). No edit,
// push, placement or world control exists.

import { Schema } from "effect";
import { defineMessageUnion } from "foldkit/message";

// ---- payload schemas ----

/** One event off the ring: the feed ships the events since the model's
 *  cursor with every qualifying transaction. `enemyKind` carries the
 *  actor's archetype — the enemy's record id, empty for a tower. */
export const GameEventRow = Schema.Struct({
	seq: Schema.Number,
	kind: Schema.String,
	id: Schema.String,
	enemyKind: Schema.String,
	x: Schema.Number,
	y: Schema.Number,
	tick: Schema.Number,
	at: Schema.Number,
	healthDelta: Schema.Number,
});
export type GameEventRow = typeof GameEventRow.Type;

/** One feed row off the store: a system kind or `agent` prose, the author
 *  (027 D11 — 0 is the system voice), and the structured details. No AI
 *  voice, no reason row. */
export const FeedEntryRow = Schema.Struct({
	id: Schema.Number,
	tick: Schema.Number,
	kind: Schema.String,
	actor: Schema.Number,
	text: Schema.String,
	details: Schema.String,
});
export type FeedEntryRow = typeof FeedEntryRow.Type;

/** One player off the players table (027 D6): the roster identity, the
 *  purse, and the two ladder tiers. */
export const HudPlayerRow = Schema.Struct({
	id: Schema.Number,
	name: Schema.String,
	colour: Schema.String,
	credits: Schema.Number,
	energyCap: Schema.Number,
	energyUsed: Schema.Number,
	towerCap: Schema.Number,
	energyTier: Schema.Number,
	towerTier: Schema.Number,
});

/** One roster entry: the tower's id and place, its owner and program state,
 *  and the attributed counters. The values are projections of the tower
 *  row — no program text rides the model. */
const HudRosterEntryRow = Schema.Struct({
	id: Schema.Number,
	x: Schema.Number,
	y: Schema.Number,
	owner: Schema.Number,
	restarting: Schema.Boolean,
	program: Schema.Literals(["live", "staged", "idle"]),
	kills: Schema.Number,
	damage: Schema.Number,
	/** The running Module's label off its accepted load row (027 D12). */
	label: Schema.String,
	/** The running program's energy draw (the sim's pricing mirrored). */
	draw: Schema.Number,
	/** The tick of the load that staged the running program. */
	loadedTick: Schema.Number,
	/** The program's shape: node count and wired weapon families. */
	summary: Schema.String,
});

export const HudSummaryRow = Schema.Struct({
	wave: Schema.Number,
	tick: Schema.Number,
	/** The session phase (027 D4): the pregame overlay's gate. */
	phase: Schema.Literals(["Pregame", "Running"]),
	/** The live wave's boss flag (027 D9/R35) — the enabling datum. */
	boss: Schema.Boolean,
	roster: Schema.Array(HudRosterEntryRow),
	players: Schema.Array(HudPlayerRow),
	counters: Schema.Struct({
		health: Schema.Number,
		kills: Schema.Number,
		/** The wave's deaths: the enemies that leaked past. */
		deaths: Schema.Number,
		waveKills: Schema.Number,
	}),
	stale: Schema.Boolean,
	restarts: Schema.Number,
	elapsedTicks: Schema.Number,
	runOrdinal: Schema.Number,
});
export type HudSummaryRow = typeof HudSummaryRow.Type;
export type HudPlayer = typeof HudPlayerRow.Type;
export type HudTower = typeof HudRosterEntryRow.Type;

/** The screens (027 D12): the Game, the Modules, the Upgrades. */
export const Screen = Schema.Literals(["game", "modules", "upgrades"]);
export type Screen = typeof Screen.Type;

/** The selection (027 D12/R7): a Tower, a player or an enemy. The enemy's
 *  u64 id rides as its decimal string (the event ring's convention). */
export const Selection = Schema.Union([
	Schema.Struct({ tag: Schema.Literals(["tower"]), id: Schema.Number }),
	Schema.Struct({ tag: Schema.Literals(["player"]), id: Schema.Number }),
	Schema.Struct({ tag: Schema.Literals(["enemy"]), id: Schema.String }),
]);
export type Selection = typeof Selection.Type;

/** The selected enemy's read, resolved off the store at selection time and
 *  shipped with every change while it stays selected: the viewer draws the
 *  glyph from the record and names the buff from the snapshot pool. */
export const EnemyReadRow = Schema.Struct({
	kind: Schema.String,
	hp: Schema.Number,
	maxHp: Schema.Number,
	/** The boss pool index, null on a plain body (027 R35). */
	boss: Schema.NullOr(Schema.Number),
	spawnWave: Schema.Number,
});
export type EnemyReadRow = typeof EnemyReadRow.Type;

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

	// The change feed: one message per qualifying transaction. `selected`
	// rides when the selection is an enemy (the per-transaction refresh of
	// its store read; null once the row is gone), absent otherwise.
	GotGameChange: {
		summary: HudSummaryRow,
		events: Schema.Array(GameEventRow),
		feed: Schema.optional(Schema.Array(FeedEntryRow)),
		selected: Schema.optional(Schema.NullOr(EnemyReadRow)),
	},

	// The stale heartbeat: the stale flag is a time predicate.
	StaleChanged: { stale: Schema.Boolean },

	// A mounted process died.
	ProcessDied: { name: Schema.String },

	// The timers: each completion carries what it timed, so a stale beat
	// cannot clear a younger banner. The queued banner re-holds itself on
	// completion (R46: the queue never drops a fold).
	CompletedBannerHold: {
		main: Schema.String,
		sub: Schema.String,
		subColour: Schema.NullOr(Schema.String),
	},

	// The reading navigation (027 D12: three screens; Escape returns).
	Navigated: { screen: Screen },

	// The selection (027 D12/R7): the arena picks a Tower or an enemy; a
	// player chip picks its player; Escape clears.
	SelectedTower: { id: Schema.Number },
	SelectedEnemy: { id: Schema.String },
	SelectedPlayer: { id: Schema.Number },
	SelectionCleared: {},
	/** The store read behind a fresh enemy selection; the command answers
	 *  with the row's viewer fields. */
	EnemyResolved: { read: Schema.NullOr(EnemyReadRow) },

	// The Upgrades screen's player selector (the tree's read, moved).
	UpgradePlayerSelected: { id: Schema.Number },

	// The Modules screen's filter row (027 D12, PNG 2): which player's
	// what-runs list (null reads every player) and the loaded/not toggle.
	ModulesPlayerSelected: { id: Schema.NullOr(Schema.Number) },
	ModulesLoadedToggled: {},

	// The Upgrades screen's selected ladder (027 D12, PNG 3): the detail
	// panel beneath the bars answers it.
	UpgradeLadderSelected: {
		ladder: Schema.Literals(["energyTier", "towerTier"]),
	},

	// The pregame start (027 D5): the browser's ONLY mutation. The request
	// opens the command; the sent record closes it (the phase flips on the
	// world row the reducer writes).
	StartRequested: {},
	StartSent: {},

	// The navbar's sound switch: the request opens the command; the
	// applied record closes it (the page's voice follows the model).
	MuteToggled: {},
	MuteApplied: { muted: Schema.Boolean },
});
export type Message = typeof Message.Type;
