// The events ring's read side (008 P5.4): since(cursor) over the ring,
// oldest first, and the cursor mint.

import { describe, expect, test } from "vitest";
import { EVENTS } from "../tokens";
import { createGameStore, readEventRows } from "./db/store";
import { latestSeq, since } from "./events";
import { createHandlers } from "./handlers";
import { enemy, flush, scriptedClock, worldRow } from "./testing/rows";

describe("since(cursor)", () => {
	test("walks the survivors oldest-first from the cursor", async () => {
		const db = createGameStore();
		const { clock, set } = scriptedClock();
		const h = createHandlers(db, clock);
		h.markApplied();
		set(1000);
		h.world(worldRow(100));
		await flush();
		for (let i = 1; i <= 3; i++) {
			set(1000 + i * 50);
			h.world(worldRow(100 + i));
			h.enemyUpserted(enemy(i, i, 0));
			h.enemyDeleted(enemy(i, i, 0));
			await flush();
		}
		const latest = latestSeq(db);
		expect(latest).toBe(6); // 3 spawns + 3 gones
		const window = since(db, latest - 2);
		expect(window.map((e) => e.seq)).toEqual([latest - 1, latest]);
		// Within a burst the kills append before the spawns; both carry the
		// resolved tick, the burst's apply stamp, and the actor's id.
		expect(window[0]).toMatchObject({
			kind: "gone",
			id: "3",
			x: 3,
			y: 0,
			tick: 103,
			at: 1150,
		});
		expect(window[1]).toMatchObject({
			kind: "spawned",
			id: "3",
			x: 3,
			tick: 103,
			at: 1150,
		});
		// The cursor at the tip reads empty.
		expect(since(db, latest)).toEqual([]);
	});

	test("a cursor older than the cap clamps to the ring's floor", async () => {
		const db = createGameStore();
		const { clock, set } = scriptedClock();
		const h = createHandlers(db, clock);
		h.markApplied();
		set(1000);
		h.world(worldRow(100));
		await flush();
		// Fill the ring past its cap: a spawn and a gone per burst.
		for (let i = 1; i <= EVENTS.ringCap / 2 + 4; i++) {
			set(1000 + i * 50);
			h.world(worldRow(100 + i));
			h.enemyUpserted(enemy(500 + i, i, 0));
			h.enemyDeleted(enemy(500 + i, i, 0));
			await flush();
		}
		const latest = latestSeq(db);
		expect(latest).toBeGreaterThan(EVENTS.ringCap);
		// A cursor from long before the ring's life reads exactly the ring's
		// contents, promptly — the walk never re-reads the shed tail.
		const started = performance.now();
		const window = since(db, 0);
		const elapsed = performance.now() - started;
		expect(window).toHaveLength(EVENTS.ringCap);
		expect(window.map((e) => e.seq)).toEqual(
			readEventRows(db)
				.map((e) => e.seq)
				.sort((a, b) => a - b),
		);
		expect(elapsed).toBeLessThan(200);
	});
});
