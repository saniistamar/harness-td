// The seed path (008 P5.1, P5.6): toJson/setJson give tests a snapshot and
// a seed with no connection. The snapshot here is produced by real bursts,
// so the round trip also proves the encoded rows and the store values
// survive the JSON pair.

import { describe, expect, test } from "vitest";
import { latestSeq } from "../events";
import { createHandlers } from "../handlers";
import { enemy, flush, scriptedClock, worldRow } from "../testing/rows";
import { advance } from "../views/motion";
import { frameMs } from "./clock";
import { seed, setJson, toJson } from "./seed";
import { createGameStore, readEnemies, readMotion, readWorld } from "./store";

async function buildSnapshot(): Promise<{ json: string; tick: number }> {
	const db = createGameStore();
	const { clock, set } = scriptedClock();
	const h = createHandlers(db, clock);
	h.markApplied();
	set(5000);
	h.world(worldRow(101, { kills: 7n }));
	h.enemyUpserted(enemy(1, 100, 0));
	await flush(); // the applied batch closes silent
	set(5050);
	h.world(worldRow(104));
	h.enemyUpserted(enemy(1, 160, 0));
	h.enemyUpserted(enemy(2, 30, 40));
	await flush(); // the live burst closes
	return { json: toJson(db), tick: 104 };
}

describe("the seed pair", () => {
	test("a snapshot seeds an equivalent store with no connection", async () => {
		const { json, tick } = await buildSnapshot();
		const db = seed(json);
		expect(readWorld(db)?.tickNo).toBe(BigInt(tick));
		expect(readEnemies(db)).toHaveLength(2);
		// The derived tables and the values ride the JSON.
		expect(readMotion(db, "enemies:1")).toMatchObject({
			targetX: 160,
			sample0: 101,
			sample1: 104,
		});
		expect(latestSeq(db)).toBe(1); // one live spawn: the applied batch's spawn is silent
		// The motion view still renders the seeded store.
		const pos = advance(db, frameMs(5125)).get("enemies:1");
		expect(pos?.x).toBeCloseTo(130, 6);
	});

	test("setJson replaces the content wholesale", async () => {
		const db = createGameStore();
		const { clock, set } = scriptedClock();
		const h = createHandlers(db, clock);
		h.markApplied();
		set(0);
		h.world(worldRow(1));
		h.enemyUpserted(enemy(1, 5, 5));
		expect(readEnemies(db)).toHaveLength(1);

		const { json } = await buildSnapshot();
		setJson(db, json);
		expect(readEnemies(db)).toHaveLength(2);
		expect(readWorld(db)?.tickNo).toBe(104n);
	});
});
