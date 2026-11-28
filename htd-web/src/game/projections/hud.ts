// The HUD summary (008 P5.4): one query over `worlds`, `waveStates`, and
// `modules`. The roster is the TinyBase query the store defines (008 D5);
// the singletons read as decoded rows; the transport-stale flag compares the
// frame clock against the last world row's apply stamp (008 D7). Pure in its
// inputs — the shell passes its own clock reading, and the projection only
// reads.

import type { WaveModifier } from "../../module_bindings/types";
import { MOTION } from "../../tokens";
import type { FrameMs } from "../db/clock";
import {
	type GameStore,
	getLastWorldAtMs,
	readModules,
	readRun,
	readWaveState,
	readWorld,
} from "../db/store";
import { ROSTER_QUERY } from "../schema";
import { readJournalRows } from "../db/store";
import { energyPool } from "./energy";

export interface HudRosterEntry {
	id: number;
	x: number;
	y: number;
	targetMode: string;
	restarting: boolean;
	/** The Board's roster state: a staged swap outranks a live program; an
	 *  idle module announces itself. */
	program: "live" | "staged" | "idle";
	/** The latest load attempt was refused (024 D7); the old program runs. */
	refused: boolean;
	/** The committed program's draw on the shared pool. */
	draw: number;
	/** A staged program's reservation. */
	pendingDraw: number;
	/** The committed program's JSON byte count. */
	bytes: number;
	/** The in-flight frame's ticks left — the ledger's live read. */
	frameTicks: number;
	/** The live branch: executing node, weapon family and target mode. */
	currentNode: string;
	frameWeapon: string;
	frameMode: string;
}

export interface HudCounters {
	integrity: number;
	resource: number;
	kills: number;
	waveKills: number;
}

/** The shared energy pool as the rows carry it (019 P6.5): the committed
 *  live draw, the staged reservations on top, the owned cap. */
export interface HudEnergy {
	live: number;
	reserved: number;
	cap: number;
}

export interface HudSummary {
	wave: number;
	tick: number;
	modifier: WaveModifier | null;
	roster: HudRosterEntry[];
	counters: HudCounters;
	/** The world's highest wave (the Board's counter row, 008 P7.3). */
	highest: number;
	/** The oracle's degraded flag, straight off the world row. */
	degraded: boolean;
	/** No world row for longer than the stale token (or none ever). */
	stale: boolean;
	restarts: number;
	/** The stopwatch (019 D5/P6.2): ticks since the run row's zero —
	 *  pauses are excluded by construction (the tick counter only advances
	 *  on simulated ticks). The run row is the read; the world row's own
	 *  `runStartTick` covers the boot burst that precedes it. */
	elapsedTicks: number;
	runOrdinal: number;
	/** The live wave's budget and slot marks (019 P5.4): the budget the
	 *  AI buys against, and each slot's next ready tick, wave-relative —
	 *  when a spawn can happen, never what. */
	budget: number | null;
	slots: number | null;
	slotReady: number[];
	/** The owned tree (019 P3.2) — the inspector's and the tree's fill. */
	ownedTechs: string[];
	/** The shared energy pool (019 P6.5): allocation vs cap. */
	energy: HudEnergy;
}

/** The roster's program state off the encoded cells (the old client's
 *  rule: staged outranks live, idle announces itself). */
const programOf = (
	programJson: string,
	pendingJson: string,
): "live" | "staged" | "idle" =>
	pendingJson.length > 0 ? "staged" : programJson.length > 0 ? "live" : "idle";

export function hudSummary(db: GameStore, nowMs: FrameMs): HudSummary {
	const world = readWorld(db);
	const waveState = readWaveState(db);
	const lastWorldAtMs = getLastWorldAtMs(db);
	const modules = readModules(db);
	const ownedTechs = world === null ? [] : world.ownedTechs;
	// One parse per program per frame: the pool and each module's share
	// come from the same walk.
	const energy = energyPool(modules, ownedTechs);
	const moduleById = new Map<number, (typeof modules)[number]>();
	const drawById = new Map<number, { live: number; reserved: number }>();
	for (let i = 0; i < modules.length; i += 1) {
		const module = modules[i];
		if (module === undefined) continue;
		moduleById.set(module.id, module);
		drawById.set(module.id, energy.draws[i] ?? { live: 0, reserved: 0 });
	}
	// The last load attempt per module: the roster's refused mark (024 D7).
	const refused = new Set<number>();
	for (const row of readJournalRows(db)) {
		if (row.kind !== "load_accepted" && row.kind !== "load_refused") continue;
		const match = /^module (\d+) · /.exec(row.text);
		if (match === null || match[1] === undefined) continue;
		const id = Number(match[1]);
		if (row.kind === "load_refused") refused.add(id);
		else refused.delete(id);
	}
	const roster: HudRosterEntry[] = db.queries
		.getResultRowIds(ROSTER_QUERY)
		// Insertion order is not a contract: the roster reads in id order.
		.sort((a, b) => Number(a) - Number(b))
		.map((rowId) => {
			const row = db.queries.getResultRow(ROSTER_QUERY, rowId);
			const id = Number(rowId);
			const module = moduleById.get(id);
			const draw = drawById.get(id) ?? { live: 0, reserved: 0 };
			return {
				id,
				x: row.x as number,
				y: row.y as number,
				targetMode: row.targetMode as string,
				restarting: row.restarting as boolean,
				program: programOf(
					row.programJson as string,
					row.pendingJson as string,
				),
				refused: refused.has(id),
				draw: draw.live,
				pendingDraw: draw.reserved,
				bytes: module?.programJson.length ?? 0,
				frameTicks: module?.frameTicks ?? 0,
				currentNode: module?.currentNode ?? "",
				frameWeapon: module?.frameWeapon ?? "",
				frameMode: module?.frameMode ?? "",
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
		modifier: waveState === null ? null : waveState.modifier,
		roster,
		counters: {
			integrity: world === null ? 0 : world.integrity,
			resource: world === null ? 0 : world.resource,
			kills: world === null ? 0 : Number(world.kills),
			waveKills: world === null ? 0 : world.waveKills,
		},
		highest: world === null ? 0 : world.highestWave,
		degraded: world?.oracleDegraded ?? false,
		stale: lastWorldAtMs === null || nowMs - lastWorldAtMs > MOTION.staleMs,
		restarts: world === null ? 0 : Number(world.restarts),
		elapsedTicks: world === null ? 0 : Number(world.tickNo) - runStartTick,
		runOrdinal: Number(runOrdinal),
		budget: waveState === null ? null : waveState.budget,
		slots: waveState === null ? null : waveState.slots,
		slotReady: waveState === null ? [] : waveState.slotReady,
		ownedTechs: [...ownedTechs],
		energy: {
			live: energy.live,
			reserved: energy.reserved,
			cap: energy.cap,
		},
	};
}
