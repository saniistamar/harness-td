// The HUD projection (008 P5.4, the 027 wire): phase, boss, roster,
// players, counters, the transport-stale flag, and the restart count — a
// read over worlds, waveStates, players, and towers.

import { describe, expect, test } from "vitest";
import { MOTION } from "../../tokens";
import { frameMs } from "../db/clock";
import { createGameStore } from "../db/store";
import { createHandlers } from "../handlers";
import {
	flush,
	neutralModifier,
	playerRow,
	scriptedClock,
	towerRow,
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
	test("reads zeros, pregame, and stale", () => {
		const { db } = rig();
		const hud = hudSummary(db, frameMs(0));
		expect(hud).toMatchObject({
			wave: 0,
			tick: 0,
			phase: "Pregame",
			boss: false,
			strength: 0,
			roster: [],
			players: [],
			stale: true,
			restarts: 0,
		});
		expect(hud.counters).toEqual({
			health: 0,
			kills: 0,
			deaths: 0,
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
				phase: { tag: "Running" },
				rate: 0.75,
				restarts: 3n,
				kills: 41n,
				waveKills: 12,
				health: 77,
				leaks: 5,
			}),
		);
		r.h.waveState({ ...waveState(neutralModifier), boss: true });
		r.h.playerUpserted(
			playerRow(1, {
				name: "ada",
				colour: "#40d0b0",
				credits: 42,
				energyTier: 2,
				towerTier: 1,
			}),
		);
		r.h.towerUpserted(towerRow(1, 200, 0, { owner: 1, kills: 9, damage: 350 }));
		r.h.towerUpserted(towerRow(2, -300, 40, { restarting: true }));
		await flush();

		const hud = hudSummary(r.db, frameMs(5000));
		expect(hud.wave).toBe(7);
		expect(hud.tick).toBe(1234);
		expect(hud.phase).toBe("Running");
		expect(hud.boss).toBe(true);
		expect(hud.strength).toBe(12);
		expect(hud.restarts).toBe(3);
		expect(hud.stale).toBe(false);
		expect(hud.counters).toEqual({
			health: 77,
			kills: 41,
			deaths: 5,
			waveKills: 12,
		});
		expect(hud.players).toEqual([
			{
				id: 1,
				name: "ada",
				displayName: "",
				siteUrl: "",
				colour: "#40d0b0",
				credits: 42,
				energyCap: 30,
				energyUsed: 0,
				towerCap: 6,
				energyTier: 2,
				towerTier: 1,
			},
		]);
		expect(hud.roster).toEqual([
			{
				id: 1,
				x: 200,
				y: 0,
				owner: 1,
				restarting: false,
				program: "live",
				kills: 9,
				damage: 350,
				label: "",
				draw: 0,
				loadedTick: 0,
				summary: "",
			},
			{
				id: 2,
				x: -300,
				y: 40,
				owner: 1,
				restarting: true,
				program: "live",
				kills: 0,
				damage: 0,
				label: "",
				draw: 0,
				loadedTick: 0,
				summary: "",
			},
		]);
	});

	test("the roster's program state: staged outranks live, idle announces itself", async () => {
		const r = rig();
		r.h.markApplied();
		r.setNow(1000);
		r.h.world(worldRow(1));
		r.h.towerUpserted(towerRow(1, 0, 0, { programJson: "", pendingJson: "" }));
		r.h.towerUpserted(towerRow(2, 0, 0, { pendingJson: '{"version":2}' }));
		r.h.towerUpserted(
			towerRow(3, 0, 0, {
				programJson: '{"version":1}',
				pendingJson: '{"version":2}',
			}),
		);
		await flush();
		expect(
			hudSummary(r.db, frameMs(1000)).roster.map((m) => m.program),
		).toEqual(["idle", "staged", "staged"]);
	});

	test("the roster reads in id order, not insertion order", async () => {
		const r = rig();
		r.h.markApplied();
		r.setNow(5000);
		r.h.world(worldRow(1));
		r.h.towerUpserted(towerRow(30, 3, 0));
		r.h.towerUpserted(towerRow(2, 1, 0));
		r.h.towerUpserted(towerRow(11, 2, 0));
		await flush();
		// Insertion order would be [30, 2, 11]; string order ["11","2","30"].
		expect(hudSummary(r.db, frameMs(5000)).roster.map((m) => m.id)).toEqual([
			2, 11, 30,
		]);
	});

	test("the players read in id order", async () => {
		const r = rig();
		r.h.markApplied();
		r.setNow(1000);
		r.h.world(worldRow(1));
		r.h.playerUpserted(playerRow(3, { name: "grace" }));
		r.h.playerUpserted(playerRow(1, { name: "ada" }));
		r.h.playerUpserted(playerRow(2, { name: "bo" }));
		await flush();
		expect(hudSummary(r.db, frameMs(1000)).players.map((p) => p.name)).toEqual([
			"ada",
			"bo",
			"grace",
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
