// The door's wire shapes: the daemon returns these as JSON, the CLI renders
// them as text. Nothing here knows the SDK.

import type { Stamp } from "./stamp.js";

export interface FeedRowData {
	readonly id: number;
	readonly tick: number;
	readonly kind: string;
	/** The acting player id; 0 = the world's own voice (027 R19). */
	readonly actor: number;
	readonly text: string;
	/** The row's structured details (`key: value · …`), as posted. */
	readonly details: string;
}

export interface Counters {
	readonly wave: number;
	readonly kills: number;
	readonly leaks: number;
	readonly health: number;
	/** The acting player's purse (027 D6: per-player credits). */
	readonly credits: number;
}

export interface Epoch {
	readonly tick: number;
	readonly counters: Counters;
}

/** One roster seat: the players row as the door shows it (027 D6). */
export interface PlayerView {
	readonly id: number;
	readonly name: string;
	readonly colour: string;
	readonly credits: number;
	readonly energyCap: number;
	readonly energyUsed: number;
	readonly towerCap: number;
	readonly energyTier: number;
	readonly towerTier: number;
}

/** One cap ladder: the tier held, the cap it buys, the next tier's price
 *  (a projection over tech-tree.json — the row carries the tier only). */
export interface LadderView {
	readonly node: string;
	readonly label: string;
	readonly tier: number;
	readonly cap: number;
	readonly cost: number | null;
	readonly bound: number | null;
}

export interface WorldView {
	readonly tick: number;
	readonly runStartTick: number;
	readonly clock: string;
	readonly phase: "pregame" | "running";
	readonly wave: number;
	readonly highest: number;
	readonly run: number;
	readonly health: number;
	/** True on the current wave's plan row (027 D9): a boss round. */
	readonly boss: boolean;
	/** The viewer's own purse; null when the read carries no credential. */
	readonly credits: number | null;
	readonly incomePerMin: number | null;
	readonly energyLive: number;
	readonly energyReserved: number;
	readonly energyCap: number;
	readonly towers: number;
	readonly towerCap: number;
	readonly nextPlace: number;
	readonly kills: number;
	readonly waveKills: number;
	readonly bountyLeft: number;
	readonly leaks: number;
	readonly restarts: number;
	readonly approach: number | null;
	readonly budget: number | null;
	readonly slots: number;
}

export interface TowerView {
	readonly id: number;
	readonly x: number;
	readonly y: number;
	/** The owning player's id, name, and colour (027 D13). */
	readonly owner: number;
	readonly ownerName: string;
	readonly ownerColour: string;
	/** True when the tower belongs to the reading player. */
	readonly mine: boolean;
	readonly kills: number;
	readonly damage: number;
	readonly live: boolean;
	readonly staged: boolean;
	readonly draw: number;
	readonly label: string | null;
	readonly node: string;
}

export interface MindView {
	readonly degraded: boolean;
	readonly answers: ReadonlyArray<{
		readonly source: string;
		readonly model: string;
		readonly ageMs: number;
	}>;
}

export interface SplitView {
	readonly wave: number;
	readonly clearTick: number;
	readonly restarts: number;
}

export interface ModifierView {
	readonly event: string;
	readonly hpMult: number;
	readonly speedMult: number;
	readonly spawnMult: number;
	readonly elites: boolean;
}

export interface TowerProgram {
	readonly id: number;
	readonly live: boolean;
	readonly staged: boolean;
	readonly program: string;
	readonly pending: string;
}

export interface StateData {
	readonly world: WorldView | null;
	readonly splits: ReadonlyArray<SplitView>;
	readonly modifier: ModifierView | null;
	readonly epochs: ReadonlyArray<Epoch>;
	readonly sinceLastRead: Counters | null;
	readonly mind: MindView | null;
	readonly towers: ReadonlyArray<TowerView>;
	/** Every seat: id, name, colour (027 D13). */
	readonly roster: ReadonlyArray<PlayerView>;
	/** The reading player, when the verb carried a credential. */
	readonly you: {
		readonly id: number;
		readonly name: string;
		readonly colour: string;
	} | null;
	/** The viewer's two cap ladders; null without a credential. */
	readonly ladders: ReadonlyArray<LadderView> | null;
	readonly feedTail: ReadonlyArray<FeedRowData>;
	readonly stamp: Stamp;
}

export interface CatalogData {
	readonly name: string;
	readonly count: number;
	readonly single: boolean;
	readonly rows: ReadonlyArray<{ readonly id: string; readonly json: string }>;
}

export interface FeedData {
	readonly rows: ReadonlyArray<FeedRowData>;
	readonly runStartTick: number;
	/** True when the tape answered past the sim's ring. */
	readonly tape: boolean;
}

export interface BoardData {
	readonly tick: number;
	readonly towers: ReadonlyArray<{
		readonly id: number;
		readonly x: number;
		readonly y: number;
		readonly staged: boolean;
	}>;
	readonly enemies: ReadonlyArray<{
		readonly kind: string;
		readonly x: number;
		readonly y: number;
	}>;
	readonly spawns: ReadonlyArray<{
		readonly tick: number;
		readonly bearing: number;
	}>;
	readonly wave: number;
	readonly health: number;
}

/** A minted seat, as `join` returns it (027 R4). */
export interface JoinOutcome {
	readonly id: number;
	readonly name: string;
	readonly colour: string;
}

export interface LoadResult {
	readonly ok: boolean;
	readonly kind: "load_accepted" | "load_refused";
	readonly row: FeedRowData | null;
	readonly tower: number;
}

export interface WriteResult {
	readonly ok: boolean;
	readonly code: string | null;
	readonly message: string | null;
	readonly row: FeedRowData | null;
}
