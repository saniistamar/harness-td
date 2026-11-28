// The door's wire shapes: the daemon returns these as JSON, the CLI renders
// them as text. Nothing here knows the SDK.

import type { Stamp } from "./stamp.js";

export interface JournalRowData {
	readonly id: number;
	readonly tick: number;
	readonly kind: string;
	readonly text: string;
}

export interface Counters {
	readonly wave: number;
	readonly kills: number;
	readonly leaks: number;
	readonly integrity: number;
	readonly resource: number;
}

export interface Epoch {
	readonly tick: number;
	readonly counters: Counters;
}

export interface WorldView {
	readonly tick: number;
	readonly runStartTick: number;
	readonly clock: string;
	readonly wave: number;
	readonly highest: number;
	readonly run: number;
	readonly integrity: number;
	readonly resource: number;
	readonly incomePerMin: number | null;
	readonly energyLive: number;
	readonly energyReserved: number;
	readonly energyCap: number;
	readonly modules: number;
	readonly moduleCap: number;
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

export interface ModuleView {
	readonly id: number;
	readonly x: number;
	readonly y: number;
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

export interface ModuleProgram {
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
	readonly modules: ReadonlyArray<ModuleView>;
	readonly tree: {
		readonly owned: ReadonlyArray<string>;
		readonly earnedNodes: number;
		readonly totalNodes: number;
	};
	readonly journalTail: ReadonlyArray<JournalRowData>;
	readonly stamp: Stamp;
}

export interface CatalogData {
	readonly name: string;
	readonly count: number;
	readonly single: boolean;
	readonly rows: ReadonlyArray<{ readonly id: string; readonly json: string }>;
}

export interface JournalData {
	readonly rows: ReadonlyArray<JournalRowData>;
	readonly runStartTick: number;
	/** True when the tape answered past the module's ring. */
	readonly tape: boolean;
}

export interface BoardData {
	readonly tick: number;
	readonly modules: ReadonlyArray<{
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
	readonly integrity: number;
	readonly resource: number;
}

export interface LoadResult {
	readonly ok: boolean;
	readonly kind: "load_accepted" | "load_refused";
	readonly row: JournalRowData | null;
	readonly module: number;
}

export interface WriteResult {
	readonly ok: boolean;
	readonly code: string | null;
	readonly message: string | null;
	readonly row: JournalRowData | null;
}
