// The HUD summary (008 P5.4): one read over `worlds`, `waveStates`,
// `players`, and `towers` (027 D4/D6). The roster is the TinyBase query the
// store defines (008 D5); the singletons read as decoded rows; the
// transport-stale flag compares the frame clock against the last world
// row's apply stamp (008 D7). Pure in its inputs — the shell passes its own
// clock reading, and the projection only reads.

import { MOTION } from "../../tokens";
import type { FrameMs } from "../db/clock";
import {
	type GameStore,
	getLastWorldAtMs,
	readFeedRows,
	readPlayers,
	readRun,
	readTowers,
	readWaveState,
	readWorld,
} from "../db/store";
import { moduleSummary, programDraw } from "../modules";
import { ROSTER_QUERY } from "../schema";

/** The session phase's tag, as the wire carries it (027 D4). */
export type Phase = "Pregame" | "Running";

export interface HudPlayer {
	id: number;
	name: string;
	/** The player's vanity name; empty falls back to `name`. */
	displayName: string;
	/** The player's optional public site; empty when none. */
	siteUrl: string;
	/** The join-minted `#rrggbb` (027 R34). */
	colour: string;
	credits: number;
	energyCap: number;
	energyUsed: number;
	towerCap: number;
	energyTier: number;
	towerTier: number;
}

export interface HudRosterEntry {
	id: number;
	x: number;
	y: number;
	/** The owning player's id (027 D3/R12). */
	owner: number;
	restarting: boolean;
	/** The Tower's program state: a staged swap outranks a live program; an
	 *  idle tower announces itself. */
	program: "live" | "staged" | "idle";
	/** The attributed counters (027 R27). */
	kills: number;
	damage: number;
	/** The running Module's label off its accepted load row (027 D12) —
	 *  the agent's own name for it; empty when no row survives the cap. */
	label: string;
	/** The running program's energy draw — the sim's own pricing mirrored
	 *  off the data home. */
	draw: number;
	/** The tick of the load that staged the running program (0 when no
	 *  row survives). */
	loadedTick: number;
	/** The program's shape: node count and wired weapon families. */
	summary: string;
}

export interface HudCounters {
	health: number;
	kills: number;
	/** The wave's deaths: the enemies that leaked past (the wire's
	 *  `leaks` counter — shared, like Health). */
	deaths: number;
	waveKills: number;
}

export interface HudSummary {
	wave: number;
	tick: number;
	phase: Phase;
	boss: boolean;
	/** The live wave's budget — the wave's strength read (019 P5.4). */
	strength: number;
	roster: HudRosterEntry[];
	players: HudPlayer[];
	counters: HudCounters;
	/** No world row for longer than the stale token (or none ever). */
	stale: boolean;
	restarts: number;
	/** The stopwatch (019 D5/P6.2): ticks since the run row's zero —
	 *  pauses are excluded by construction (the tick counter only advances
	 *  on simulated ticks). */
	elapsedTicks: number;
	runOrdinal: number;
}

/** The roster's program state off the encoded cells (the old client's
 *  rule: staged outranks live, idle announces itself). */
const programOf = (
	programJson: string,
	pendingJson: string,
): "live" | "staged" | "idle" =>
	pendingJson.length > 0 ? "staged" : programJson.length > 0 ? "live" : "idle";

/** The tower's latest accepted-load row, per tower id: the module's label
 *  (the agent's own name, the details' `module:` segment) and the tick it
 *  staged at — the PNG list's "loaded when". The Feed keeps the
 *  authoritative full record; the cap's survivors are all the watch reads. */
const loadLabels = (
	db: GameStore,
): Map<number, { label: string; tick: number }> => {
	const latest = new Map<number, { label: string; tick: number }>();
	for (const row of readFeedRows(db)) {
		if (row.kind !== "load_accepted") continue;
		const tower = /tower: (\d+)/.exec(row.details);
		if (tower === null) continue;
		latest.set(Number(tower[1]), {
			label: /module: ([^·]*)/.exec(row.details)?.[1]?.trim() ?? "",
			tick: Number(row.tick),
		});
	}
	return latest;
};

export function hudSummary(db: GameStore, nowMs: FrameMs): HudSummary {
	const world = readWorld(db);
	const waveState = readWaveState(db);
	const lastWorldAtMs = getLastWorldAtMs(db);
	const towers = readTowers(db);
	const loads = loadLabels(db);
	const players = readPlayers(db).map((p) => ({
		id: p.id,
		name: p.name,
		displayName: p.displayName,
		siteUrl: p.siteUrl,
		colour: p.colour,
		credits: p.credits,
		energyCap: p.energyCap,
		energyUsed: p.energyUsed,
		towerCap: p.towerCap,
		energyTier: p.energyTier,
		towerTier: p.towerTier,
	}));
	const roster: HudRosterEntry[] = db.queries
		.getResultRowIds(ROSTER_QUERY)
		// Insertion order is not a contract: the roster reads in id order.
		.sort((a, b) => Number(a) - Number(b))
		.map((rowId) => {
			const row = db.queries.getResultRow(ROSTER_QUERY, rowId);
			const tower = towers.find((m) => m.id === Number(rowId));
			const id = Number(rowId);
			const programJson = (row.programJson as string) ?? "";
			const pendingJson = (row.pendingJson as string) ?? "";
			// What runs prices the row: the staged swap outranks (the same
			// rule `programOf` names), so its draw and shape are the read.
			const running = pendingJson.length > 0 ? pendingJson : programJson;
			const load = loads.get(id);
			return {
				id,
				x: row.x as number,
				y: row.y as number,
				owner: tower?.owner ?? 0,
				restarting: row.restarting as boolean,
				program: programOf(programJson, pendingJson),
				kills: tower?.kills ?? 0,
				damage: tower?.damage ?? 0,
				label: load?.label ?? "",
				draw: programDraw(running),
				loadedTick: load?.tick ?? 0,
				summary: moduleSummary(running),
			};
		});
	// The run row is the stopwatch's read (019 D5); the world row carries
	// the same zero and covers the burst before the run row lands.
	const runOrdinal = world === null ? 0n : world.runOrdinal;
	const run = runOrdinal === 0n ? null : readRun(db, runOrdinal);
	const runStartTick = Number(run?.runStartTick ?? world?.runStartTick ?? 0n);
	return {
		wave: world === null ? 0 : world.wave,
		tick: world === null ? 0 : Number(world.tickNo),
		phase: world === null ? "Pregame" : (world.phase.tag as Phase),
		boss: waveState?.boss ?? false,
		strength: waveState?.budget ?? 0,
		roster,
		players,
		counters: {
			health: world === null ? 0 : world.health,
			kills: world === null ? 0 : Number(world.kills),
			deaths: world === null ? 0 : world.leaks,
			waveKills: world === null ? 0 : world.waveKills,
		},
		stale: lastWorldAtMs === null || nowMs - lastWorldAtMs > MOTION.staleMs,
		restarts: world === null ? 0 : Number(world.restarts),
		elapsedTicks: world === null ? 0 : Number(world.tickNo) - runStartTick,
		runOrdinal: Number(runOrdinal),
	};
}
