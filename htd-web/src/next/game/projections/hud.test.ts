// The HUD projection (008 P5.4): wave, tick, modifier, roster, counters,
// the degraded flag, the transport-stale flag, and the restart count — a
// TinyBase query over worlds, waveStates, and modules.

import { describe, expect, test } from "vitest";
import { MOTION } from "../../tokens";
import { frameMs } from "../db/clock";
import { createGameStore } from "../db/store";
import { createHandlers } from "../handlers";
import {
	flush,
	moduleRow,
	neutralModifier,
	scriptedClock,
	waveState,
	worldRow,
} from "../testing/rows";
import { hudSummary } from "./hud";

function rig() {
	const db = createGameStore();
	const { clock, set } = scriptedClock();
	const h = createHandlers(db, clock);
	return { db, h, setNow: set };
}

describe("an empty world", () => {
	test("reads zeros and stale", () => {
		const { db } = rig();
		const hud = hudSummary(db, frameMs(0));
		expect(hud).toMatchObject({
			wave: 0,
			tick: 0,
			modifier: null,
			roster: [],
			degraded: false,
			stale: true,
			restarts: 0,
		});
		expect(hud.counters).toEqual({
			integrity: 0,
			resource: 0,
			kills: 0,
			waveKills: 0,
		});
	});
});

describe("a populated world", () => {
	test("reads the singletons, the roster query, and the flags", async () => {
		const r = rig();
		r.h.markApplied();
		r.setNow(5000);
		r.h.world(
			worldRow(1234, {
				wave: 7,
				highestWave: 9,
				restarts: 3n,
				kills: 41n,
				waveKills: 12,
				integrity: 77,
				resource: 42,
				oracleDegraded: true,
			}),
		);
		r.h.waveState(
			waveState({ ...neutralModifier, event: { tag: "Surge" }, hpMult: 1.4 }),
		);
		r.h.moduleUpserted(moduleRow(1, 200, 0, { targetMode: "strongest" }));
		r.h.moduleUpserted(moduleRow(2, -300, 40, { restarting: true }));
		await flush();

		const hud = hudSummary(r.db, frameMs(5000));
		expect(hud.wave).toBe(7);
		expect(hud.tick).toBe(1234);
		expect(hud.modifier?.event).toEqual({ tag: "Surge" });
		expect(hud.degraded).toBe(true);
		expect(hud.restarts).toBe(3);
		expect(hud.stale).toBe(false);
		expect(hud.counters).toEqual({
			integrity: 77,
			resource: 42,
			kills: 41,
			waveKills: 12,
		});
		expect(hud.roster).toEqual([
			{ id: 1, x: 200, y: 0, targetMode: "strongest", restarting: false },
			{ id: 2, x: -300, y: 40, targetMode: "nearest", restarting: true },
		]);
	});

	test("the roster reads in id order, not insertion order", async () => {
		const r = rig();
		r.h.markApplied();
		r.setNow(5000);
		r.h.world(worldRow(1));
		r.h.moduleUpserted(moduleRow(30, 3, 0));
		r.h.moduleUpserted(moduleRow(2, 1, 0));
		r.h.moduleUpserted(moduleRow(11, 2, 0));
		await flush();
		// Insertion order would be [30, 2, 11]; string order ["11","2","30"].
		expect(hudSummary(r.db, frameMs(5000)).roster.map((m) => m.id)).toEqual([
			2, 11, 30,
		]);
	});

	test("the transport-stale flag crosses at the token", async () => {
		const r = rig();
		r.h.markApplied();
		r.setNow(1000);
		r.h.world(worldRow(5));
		await flush();
		// Strictly past the token: stale. At the token: not yet.
		expect(hudSummary(r.db, frameMs(1000 + MOTION.staleMs)).stale).toBe(false);
		expect(hudSummary(r.db, frameMs(1000 + MOTION.staleMs + 1)).stale).toBe(
			true,
		);
	});
});
