// The HUD summary (008 P5.4): one query over `worlds`, `waveStates`, and
// `modules`. The roster is the TinyBase query the store defines (008 D5);
// the singletons read as decoded rows; the transport-stale flag compares the
// frame clock against the last world row's apply stamp (008 D7). Pure in its
// inputs — the shell passes its own clock reading, and the projection only
// reads.

import type { WaveModifier } from "../../../module_bindings/types";
import { MOTION } from "../../tokens";
import type { FrameMs } from "../db/clock";
import {
	type GameStore,
	getLastWorldAtMs,
	readWaveState,
	readWorld,
} from "../db/store";
import { ROSTER_QUERY } from "../schema";

export interface HudRosterEntry {
	id: number;
	x: number;
	y: number;
	targetMode: string;
	restarting: boolean;
}

export interface HudCounters {
	integrity: number;
	resource: number;
	kills: number;
	waveKills: number;
}

export interface HudSummary {
	wave: number;
	tick: number;
	modifier: WaveModifier | null;
	roster: HudRosterEntry[];
	counters: HudCounters;
	/** The oracle's degraded flag, straight off the world row. */
	degraded: boolean;
	/** No world row for longer than the stale token (or none ever). */
	stale: boolean;
	restarts: number;
}

export function hudSummary(db: GameStore, nowMs: FrameMs): HudSummary {
	const world = readWorld(db);
	const waveState = readWaveState(db);
	const lastWorldAtMs = getLastWorldAtMs(db);
	const roster: HudRosterEntry[] = db.queries
		.getResultRowIds(ROSTER_QUERY)
		// Insertion order is not a contract: the roster reads in id order.
		.sort((a, b) => Number(a) - Number(b))
		.map((rowId) => {
			const row = db.queries.getResultRow(ROSTER_QUERY, rowId);
			return {
				id: Number(rowId),
				x: row.x as number,
				y: row.y as number,
				targetMode: row.targetMode as string,
				restarting: row.restarting as boolean,
			};
		});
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
		degraded: world?.oracleDegraded ?? false,
		stale: lastWorldAtMs === null || nowMs - lastWorldAtMs > MOTION.staleMs,
		restarts: world === null ? 0 : Number(world.restarts),
	};
}
