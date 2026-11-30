// The game database's declared schemas (008 P5.2). The subscribed public
// tables mirror the sim's rows; `worlds` and `waveStates` are singletons
// (one fixed row id each), `players` and `towers` are keyed by id, `enemies`
// and `projectiles` by entity id, `beams` by id. Three derived tables ride
// beside them: `motion` — one persistent segment per moving entity, keyed
// with the entity key — `events`, the ring keyed by sequence, and
// `enemyMeta`, the spawn-time mirror keyed with the entity key.
//
// Every cell holds what TinyBase holds: string, number, boolean, object,
// array. The u64/bigint ids, the binary identities, the timestamps, and the
// sim's tagged enums (the session phase as its tag) are encoded by the
// boundary codec (db/codec.ts) before they land here; row ids carry the
// entity id, so no id cell is stored twice.

import type { TablesSchema, ValuesSchema } from "tinybase/store";
import type { WaveModifier } from "../module_bindings/types";

/** Table ids, the only strings that name a table anywhere in the tree. */
export const TABLES = {
	worlds: "worlds",
	waveStates: "waveStates",
	runs: "runs",
	players: "players",
	waveSplits: "waveSplits",
	feed: "feed",
	towers: "towers",
	enemies: "enemies",
	projectiles: "projectiles",
	beams: "beams",
	motion: "motion",
	events: "events",
	enemyMeta: "enemyMeta",
} as const;

/** The singletons' fixed row ids. */
export const WORLD_ROW_ID = "world";
export const WAVE_STATE_ROW_ID = "waveState";

/** Store-level values: the event ring's high-water sequence and the wall
 *  clock of the last world row (the transport-stale gate reads it). */
export const VALUE_IDS = {
	eventSeq: "eventSeq",
	lastWorldAtMs: "lastWorldAtMs",
} as const;

/** The TinyBase query behind the HUD's tower roster (008 D5: queries are
 *  TinyBase queries). Defined once, at store creation — projections only
 *  read it. */
export const ROSTER_QUERY = "hudRoster";

// ---- encoded row shapes (what the codec stores) ----

/** A world row as stored: u64 scalars are decimal strings, the identity is
 *  hex, the timestamp a millisecond number, and the session phase rides as
 *  its tag string (027 D4). */
export interface EncodedWorld {
	identity: string;
	health: number;
	/** The session phase's tag: `"Pregame"` or `"Running"`. */
	phase: string;
	/** The run's stored kill-reward rate (027 R28). */
	rate: number;
	/** The join counter (027 R33). */
	nextPlayerId: number;
	wave: number;
	highestWave: number;
	tickNo: string;
	nextId: string;
	nextTowerId: number;
	lastTickAt: number;
	pauseSkips: string;
	restarts: string;
	kills: string;
	leaks: number;
	waveKills: number;
	oracleDegraded: boolean;
	/** The stopwatch's zero and the run ordinal (019 P5): u64 → decimal. */
	runStartTick: string;
	runOrdinal: string;
}

export interface EncodedWaveState {
	identity: string;
	/** The boundary roll rides as an object cell, verbatim. */
	modifier: WaveModifier;
	elitesSpawned: number;
	/** The live wave's budget and slots, each slot's next ready tick
	 *  (019 P5.4) — the board's budget readout and slot refill marks. */
	budget: number;
	slots: number;
	slotReady: number[];
	/** The live wave's boss flag (027 D9/R35) — the enabling datum the
	 *  watch renders. */
	boss: boolean;
}

/** A run row (019 D5/P5.2), keyed by decimal ordinal in the row id: the
 *  stopwatch's zero, the run's live restart count, and 027 R23's roster
 *  size + rate tags. */
export interface EncodedRun {
	identity: string;
	runStartTick: string;
	restarts: string;
	roster: number;
	rate: number;
}

/** A player row (027 D6), keyed by decimal id in the row id: the name and
 *  minted colour, the purse, and the two ladder tiers. */
export interface EncodedPlayer {
	identity: string;
	paletteIndex: number;
	name: string;
	colour: string;
	credits: number;
	energyCap: number;
	energyUsed: number;
	towerCap: number;
	energyTier: number;
	towerTier: number;
	wavePaid: number;
}

/** A wave split (019 D5/P5.2), keyed by decimal id: the wave, the tick it
 *  cleared on, and the run ordinal + restart count as of the clear. */
export interface EncodedWaveSplit {
	identity: string;
	run: string;
	wave: number;
	clearTick: string;
	restarts: string;
}

/** A feed row (019 D6/P5.3), keyed by decimal id: the tick it landed
 *  on, a system kind or `agent`, the author (027 D11 — 0 is the system
 *  voice), the text, and the structured details. */
export interface EncodedFeedRow {
	identity: string;
	tick: string;
	kind: string;
	actor: number;
	text: string;
	details: string;
	note: string;
	/** The arena anchor, absent on unanchored rows. */
	anchorX?: number;
	anchorY?: number;
}

/** `towers`, keyed by decimal id in the row id (u32 fits a number). */
export interface EncodedTower {
	identity: string;
	/** The owning player's id (027 D3/R12). */
	owner: number;
	placedCost: number;
	kills: number;
	damage: number;
	x: number;
	y: number;
	heading: number;
	targetMode: string;
	programJson: string;
	pendingJson: string;
	frameNode: string;
	frameKey: string;
	frameTicks: number;
	frameDeg: number;
	frameT: number;
	frameCond: boolean;
	frameWeapon: string;
	frameMode: string;
	frameTx: number;
	frameTy: number;
	frameDigest: string;
	frameOccupied: number;
	decision: number;
	restarting: boolean;
	latch: string;
	currentNode: string;
}

/** `enemies`/`projectiles`, keyed by decimal u64 id in the row id. */
export interface EncodedEnemy {
	identity: string;
	kind: string;
	spawnWave: number;
	x: number;
	y: number;
	hp: number;
	r: number;
	speed: number;
	elite: boolean;
	/** The boss pool index (027 D9/R35) — absent on a plain body. */
	boss?: number;
}

export interface EncodedProjectile {
	identity: string;
	kind: string;
	/** The firing tower's id. */
	tower: number;
	x: number;
	y: number;
	vx: number;
	vy: number;
	dmg: number;
	splash: number;
	r: number;
	ttl: number;
}

/** `beams`, keyed by decimal u64 id. */
export interface EncodedBeam {
	identity: string;
	tower: number;
	x1: number;
	y1: number;
	x2: number;
	y2: number;
	ttl: number;
}

/** One persistent motion segment (008 D6). The segment runs from the
 *  previous target to the new one over the frame-clock window
 *  `[startMs, endMs]`; its duration is the service-measured span between the
 *  two samples (shortened by the slew token after a hold). `hold` marks the
 *  segment whose predecessor ended before its row applied. The previous
 *  segment's geometry is kept so the tail still playing at apply time
 *  renders through to `startMs` — a new target never pops. */
export interface MotionRow {
	startX: number;
	startY: number;
	targetX: number;
	targetY: number;
	/** The two service sample times (ticks). */
	sample0: number;
	sample1: number;
	startMs: number;
	endMs: number;
	hold: boolean;
	prevStartX: number;
	prevStartY: number;
	prevStartMs: number;
}

/** One ring entry. Positions are rendered positions, not row values
 *  (008 D6); `at` is the burst's apply stamp, `tick` the resolved world
 *  tick at close. `healthDelta` is the burst's core-health change
 *  (008 P8: the leak beat fires on it alone; every event of a burst
 *  carries the same delta, 0 when the core was untouched). */
export interface EventRow {
	seq: number;
	kind: string;
	/** The actor as a decimal id string: the tower's id for `swapped`, the
	 *  entity's id for `spawned`/`gone` — the position cannot name it. */
	id: string;
	/** The actor's archetype: the enemy row's `kind` for `spawned`/`gone`,
	 *  empty for a tower's `swapped` — the W10 debut gate reads it. */
	enemyKind: string;
	x: number;
	y: number;
	tick: number;
	at: number;
	healthDelta: number;
}

/** `enemyMeta` — the spawn-time mirror, keyed with the entity key: what the
 *  enemy's first row showed at intake, written in the same transaction as
 *  that insert and deleted with the entity. 019 P6.1: the max HP IS the
 *  intake hp — the row arrives full (the sim spawns from the authored
 *  record), damage only lowers it; no wave formula predicts a price. */
export interface EnemyMetaRow {
	/** The intake hp (the spawn-time full health). */
	maxHp: number;
}

/** Entity keys — the motion table and the frame share them. */
export const enemyKey = (id: bigint): string => `${TABLES.enemies}:${id}`;
export const projectileKey = (id: bigint): string =>
	`${TABLES.projectiles}:${id}`;
export const towerKey = (id: number): string => `${TABLES.towers}:${id}`;

export const TABLES_SCHEMA: TablesSchema = {
	[TABLES.worlds]: {
		identity: { type: "string" },
		health: { type: "number" },
		phase: { type: "string" },
		rate: { type: "number" },
		wave: { type: "number" },
		highestWave: { type: "number" },
		tickNo: { type: "string" },
		nextId: { type: "string" },
		nextTowerId: { type: "number" },
		lastTickAt: { type: "number" },
		pauseSkips: { type: "string" },
		restarts: { type: "string" },
		kills: { type: "string" },
		leaks: { type: "number" },
		waveKills: { type: "number" },
		oracleDegraded: { type: "boolean" },
		runStartTick: { type: "string" },
		runOrdinal: { type: "string" },
	},
	[TABLES.runs]: {
		identity: { type: "string" },
		runStartTick: { type: "string" },
		restarts: { type: "string" },
		roster: { type: "number" },
		rate: { type: "number" },
	},
	[TABLES.players]: {
		identity: { type: "string" },
		paletteIndex: { type: "number" },
		name: { type: "string" },
		colour: { type: "string" },
		credits: { type: "number" },
		energyCap: { type: "number" },
		energyUsed: { type: "number" },
		towerCap: { type: "number" },
		energyTier: { type: "number" },
		towerTier: { type: "number" },
		wavePaid: { type: "number" },
	},
	[TABLES.waveSplits]: {
		identity: { type: "string" },
		run: { type: "string" },
		wave: { type: "number" },
		clearTick: { type: "string" },
		restarts: { type: "string" },
	},
	[TABLES.feed]: {
		identity: { type: "string" },
		tick: { type: "string" },
		kind: { type: "string" },
		actor: { type: "number" },
		text: { type: "string" },
		details: { type: "string" },
		note: { type: "string" },
		anchorX: { type: "number" },
		anchorY: { type: "number" },
	},
	[TABLES.waveStates]: {
		identity: { type: "string" },
		modifier: { type: "object" },
		elitesSpawned: { type: "number" },
		budget: { type: "number" },
		slots: { type: "number" },
		slotReady: { type: "array" },
		boss: { type: "boolean" },
	},
	[TABLES.towers]: {
		identity: { type: "string" },
		owner: { type: "number" },
		placedCost: { type: "number" },
		kills: { type: "number" },
		damage: { type: "number" },
		x: { type: "number" },
		y: { type: "number" },
		heading: { type: "number" },
		targetMode: { type: "string" },
		programJson: { type: "string" },
		pendingJson: { type: "string" },
		frameNode: { type: "string" },
		frameKey: { type: "string" },
		frameTicks: { type: "number" },
		frameDeg: { type: "number" },
		frameT: { type: "number" },
		frameCond: { type: "boolean" },
		frameWeapon: { type: "string" },
		frameMode: { type: "string" },
		frameTx: { type: "number" },
		frameTy: { type: "number" },
		frameDigest: { type: "string" },
		frameOccupied: { type: "number" },
		decision: { type: "number" },
		restarting: { type: "boolean" },
		latch: { type: "string" },
		currentNode: { type: "string" },
	},
	[TABLES.enemies]: {
		identity: { type: "string" },
		kind: { type: "string" },
		spawnWave: { type: "number" },
		x: { type: "number" },
		y: { type: "number" },
		hp: { type: "number" },
		r: { type: "number" },
		speed: { type: "number" },
		elite: { type: "boolean" },
		boss: { type: "number" },
	},
	[TABLES.projectiles]: {
		identity: { type: "string" },
		kind: { type: "string" },
		tower: { type: "number" },
		x: { type: "number" },
		y: { type: "number" },
		vx: { type: "number" },
		vy: { type: "number" },
		dmg: { type: "number" },
		splash: { type: "number" },
		r: { type: "number" },
		ttl: { type: "number" },
	},
	[TABLES.beams]: {
		identity: { type: "string" },
		tower: { type: "number" },
		x1: { type: "number" },
		y1: { type: "number" },
		x2: { type: "number" },
		y2: { type: "number" },
		ttl: { type: "number" },
	},
	[TABLES.motion]: {
		startX: { type: "number" },
		startY: { type: "number" },
		targetX: { type: "number" },
		targetY: { type: "number" },
		sample0: { type: "number" },
		sample1: { type: "number" },
		startMs: { type: "number" },
		endMs: { type: "number" },
		hold: { type: "boolean" },
		prevStartX: { type: "number" },
		prevStartY: { type: "number" },
		prevStartMs: { type: "number" },
	},
	[TABLES.events]: {
		seq: { type: "number" },
		kind: { type: "string" },
		id: { type: "string" },
		enemyKind: { type: "string" },
		x: { type: "number" },
		y: { type: "number" },
		tick: { type: "number" },
		at: { type: "number" },
		healthDelta: { type: "number" },
	},
	[TABLES.enemyMeta]: {
		maxHp: { type: "number" },
	},
};

export const VALUES_SCHEMA: ValuesSchema = {
	[VALUE_IDS.eventSeq]: { type: "number" },
	[VALUE_IDS.lastWorldAtMs]: { type: "number" },
};
