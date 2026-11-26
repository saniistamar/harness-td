// The burst contracts (008 P5.6, 008 D5): one transaction per burst, the
// empty burst, rollback with the burst counted, batch order independence,
// replay idempotence, the reconnect replay, the ring cap, a derived row
// deleted with its entity, one listener call per transaction — and the
// assertions of tests/world-store.test.ts that carry over to this tree
// (W8 application gating, R3 restart gating, event positions at rendered
// positions). Every store is seeded empty and driven through the handlers;
// the seed path itself is proven in db/seed.test.ts.

import { describe, expect, test } from "vitest";
import { EVENTS, RUST } from "../tokens";
import { frameMs } from "./db/clock";
import {
	createGameStore,
	type GameStore,
	putEnemy,
	readEnemies,
	readEnemyMeta,
	readEventRows,
	readMotion,
	readWorld,
	readWorldTick,
} from "./db/store";
import { type GameEvent, latestSeq, since } from "./events";
import { createHandlers, type Handlers } from "./handlers";
import { renderFrame } from "./projections/frame";
import { enemyKey } from "./schema";
import {
	enemy,
	flush,
	moduleRow,
	neutralModifier,
	scriptedClock,
	waveState,
	worldRow,
} from "./testing/rows";
import { advance } from "./views/motion";

interface Rig {
	db: GameStore;
	h: Handlers;
	setNow: (ms: number) => void;
	transactions: {
		fired: number;
		touched: Array<[cellsTouched: boolean, valuesTouched: boolean]>;
	};
}

function rig(faults?: Parameters<typeof createHandlers>[2]): Rig {
	const db = createGameStore();
	const { clock, set } = scriptedClock();
	const transactions = {
		fired: 0,
		touched: [] as Array<[boolean, boolean]>,
	};
	db.store.addDidFinishTransactionListener((store) => {
		const [cellsTouched, valuesTouched] = store.getTransactionLog();
		transactions.fired += 1;
		transactions.touched.push([cellsTouched, valuesTouched]);
	});
	return {
		db,
		h: createHandlers(db, clock, faults),
		setNow: set,
		transactions,
	};
}

/** The burst's gone-events, isolated from the ring's spawned/swapped feed. */
function goneEvents(r: Rig): GameEvent[] {
	return since(r.db, 0).filter((e) => e.kind === "gone");
}

function liveWorld(r: Rig, tick: number, restarts = 0): void {
	r.h.markApplied();
	r.setNow(tick * 50);
	r.h.world(worldRow(tick, { restarts: BigInt(restarts) }));
}

describe("a burst as one transaction", () => {
	test("a three-callback burst fires the finish listener once", async () => {
		const r = rig();
		liveWorld(r, 100);
		await flush();
		expect(r.transactions.fired).toBe(1);

		r.setNow(100 * 50 + 50);
		r.h.world(worldRow(101));
		r.h.enemyUpserted(enemy(1, 10, 0));
		r.h.enemyUpserted(enemy(2, 20, 0));
		await flush();
		// One listener call per transaction: rows, motion, and events share it.
		expect(r.transactions.fired).toBe(2);
		expect(readMotion(r.db, "enemies:1")).not.toBeNull();
		expect(readMotion(r.db, "enemies:2")).not.toBeNull();
	});

	test("the derived rows land in the same transaction", async () => {
		const r = rig();
		liveWorld(r, 100);
		await flush();
		r.setNow(100 * 50 + 50);
		r.h.world(worldRow(101));
		r.h.enemyUpserted(enemy(1, 10, 0));
		await flush();
		// The motion row exists and the store saw exactly one transaction.
		expect(readMotion(r.db, "enemies:1")).toMatchObject({
			startX: 10,
			targetX: 10,
			sample0: 101,
			sample1: 101,
		});
		expect(r.transactions.fired).toBe(2);
	});

	// The re-homed budget proof of the deleted tests/codec-spike.test.ts:
	// the spike's bound, in burst shape.
	test("a burst of 200 entity upserts closes well under one second", async () => {
		const r = rig();
		liveWorld(r, 100);
		await flush();
		r.setNow(100 * 50 + 50);
		r.h.world(worldRow(101));
		const firedBefore = r.transactions.fired;
		const started = performance.now();
		for (let i = 1; i <= 200; i++) {
			r.h.enemyUpserted(enemy(1000 + i, i, 0));
		}
		await flush();
		const elapsed = performance.now() - started;
		expect(readEnemies(r.db)).toHaveLength(200);
		// The listener-once assertion: the burst is one transaction, fired once.
		expect(r.transactions.fired).toBe(firedBefore + 1);
		expect(elapsed).toBeLessThan(1000);
	});
});

describe("the empty burst", () => {
	test("an unchanged row writes nothing", async () => {
		const r = rig();
		liveWorld(r, 100);
		r.h.enemyUpserted(enemy(1, 10, 0));
		await flush();
		const tables = r.db.store.getTables();
		const motion = readMotion(r.db, "enemies:1");
		expect(r.h.failedBursts()).toBe(0);

		// The replay: identical row, no net change, nothing derived.
		r.h.enemyUpserted(enemy(1, 10, 0));
		await flush();
		expect(r.db.store.getTables()).toEqual(tables);
		expect(readMotion(r.db, "enemies:1")).toEqual(motion);
		expect(r.h.failedBursts()).toBe(0);
	});
});

describe("rollback by a failing handler", () => {
	test("a throwing handler rolls the burst back and counts it", async () => {
		let boom = false;
		const r = rig({
			enemies: () => {
				if (boom) throw new Error("handler exploded");
			},
		});
		liveWorld(r, 100);
		await flush();

		// The burst: the world row lands, then the enemy handler throws.
		boom = true;
		r.setNow(100 * 50 + 50);
		r.h.world(worldRow(101));
		r.h.enemyUpserted(enemy(1, 10, 0));
		await flush();
		// The burst is dropped whole: no world row, no motion row.
		expect(readWorldTick(r.db)).toBe(100);
		expect(readMotion(r.db, "enemies:1")).toBeNull();
		expect(r.h.failedBursts()).toBe(1);
		// TinyBase v10 fires did-finish for rolled-back transactions too —
		// the log reports nothing touched; consumers must filter (R9).
		expect(r.transactions.fired).toBe(2);
		expect(r.transactions.touched.at(-1)).toEqual([false, false]);

		// The connection stays: the next burst applies normally.
		boom = false;
		r.setNow(100 * 50 + 100);
		r.h.world(worldRow(102));
		r.h.enemyUpserted(enemy(1, 10, 0));
		await flush();
		expect(readWorldTick(r.db)).toBe(102);
		expect(readMotion(r.db, "enemies:1")).not.toBeNull();
		expect(r.h.failedBursts()).toBe(1);
		// The applied burst's fire reports the touch.
		expect(r.transactions.fired).toBe(3);
		expect(r.transactions.touched.at(-1)).toEqual([true, true]);
	});
});

describe("batch order independence", () => {
	test("world-first and world-last bursts produce identical motion", async () => {
		const build = async (worldFirst: boolean): Promise<GameStore> => {
			const r = rig();
			liveWorld(r, 100);
			r.h.enemyUpserted(enemy(1, 10, 0));
			await flush();
			r.setNow(100 * 50 + 50);
			if (worldFirst) {
				r.h.world(worldRow(103));
				r.h.enemyUpserted(enemy(1, 40, 0));
			} else {
				r.h.enemyUpserted(enemy(1, 40, 0));
				r.h.world(worldRow(103));
			}
			await flush();
			return r.db;
		};
		const a = await build(true);
		const b = await build(false);
		// Both orders resolve the same stamps: same tick, same apply.
		expect(readMotion(a, "enemies:1")).toEqual(readMotion(b, "enemies:1"));
		expect(readEnemies(a)).toEqual(readEnemies(b));
	});
});

describe("replay idempotence", () => {
	test("an unchanged row keeps its target", async () => {
		const r = rig();
		liveWorld(r, 100);
		r.h.enemyUpserted(enemy(1, 10, 0));
		await flush();
		r.setNow(100 * 50 + 50);
		r.h.world(worldRow(103));
		r.h.enemyUpserted(enemy(1, 40, 0));
		await flush();
		const record = readMotion(r.db, "enemies:1");
		expect(record).toMatchObject({ startX: 10, targetX: 40, sample1: 103 });

		// The replayed row: same position as the current target — no rewrite.
		r.setNow(100 * 50 + 100);
		r.h.enemyUpserted(enemy(1, 40, 0));
		await flush();
		expect(readMotion(r.db, "enemies:1")).toEqual(record);
	});
});

describe("the reconnect replay", () => {
	test("changed and unchanged rows replay without a pop", async () => {
		const r = rig();
		liveWorld(r, 100);
		r.h.enemyUpserted(enemy(1, 100, 0));
		r.h.enemyUpserted(enemy(2, 0, 50));
		await flush();
		// Mid-flight of a stretched segment (3 ticks ahead).
		r.setNow(100 * 50 + 50);
		r.h.world(worldRow(103));
		r.h.enemyUpserted(enemy(1, 130, 0));
		await flush();
		const mid = 100 * 50 + 75;
		r.setNow(mid);
		const before = advance(r.db, frameMs(mid));

		// The reconnect: applied batch, changed row and unchanged row. The
		// replay's rows apply at 5060 — before the sampled frame, whose tail
		// seeds from the position rendered at that apply stamp.
		r.h.markApplied();
		r.setNow(100 * 50 + 60);
		r.h.world(worldRow(104));
		r.h.enemyUpserted(enemy(1, 140, 0)); // changed
		r.h.enemyUpserted(enemy(2, 0, 50)); // unchanged
		await flush();

		r.setNow(mid);
		const after = advance(r.db, frameMs(mid));
		// The replay does not move a rendered entity: no pop.
		expect(after.get("enemies:1")).toEqual(before.get("enemies:1"));
		expect(after.get("enemies:2")).toEqual(before.get("enemies:2"));
	});

	test("replayed deletes in the applied batch land silent", async () => {
		const r = rig();
		liveWorld(r, 100);
		r.h.enemyUpserted(enemy(1, 10, 0));
		await flush();
		// The applied batch's deletes are silent (W8), then live ticks burst.
		r.h.markApplied();
		r.h.enemyUpserted(enemy(1, 10, 0));
		r.h.enemyDeleted(enemy(1, 10, 0));
		await flush();
		expect(goneEvents(r)).toHaveLength(0);
		r.setNow(100 * 50 + 50);
		r.h.enemyUpserted(enemy(2, 20, 0));
		r.h.enemyDeleted(enemy(2, 20, 0));
		await flush();
		expect(goneEvents(r)).toHaveLength(1);
	});
});

describe("application gating (W8, carried from world-store.test.ts)", () => {
	test("starts silent: the first batch writes rows but no events", async () => {
		const r = rig();
		r.h.enemyUpserted(enemy(1, 10, 10));
		r.h.enemyDeleted(enemy(1, 10, 10));
		await flush();
		expect(readEnemies(r.db)).toHaveLength(0); // rows still land
		expect(since(r.db, 0)).toHaveLength(0);
		expect(latestSeq(r.db)).toBe(0);
	});

	test("resumed delete batches remove silently until onApplied", async () => {
		const r = rig();
		liveWorld(r, 100);
		await flush();
		r.h.enemyUpserted(enemy(5, 30, 30));
		await flush();
		// A reconnect's applied batch: its deletes land silently.
		r.h.markApplied();
		r.h.enemyUpserted(enemy(5, 30, 30));
		r.h.enemyDeleted(enemy(5, 30, 30));
		await flush();
		expect(goneEvents(r)).toHaveLength(0);
		// The NEXT dispatch is a live tick: the kill bursts again.
		r.setNow(100 * 50 + 50);
		r.h.enemyUpserted(enemy(7, 50, 50));
		r.h.enemyDeleted(enemy(7, 50, 50));
		await flush();
		expect(goneEvents(r)).toHaveLength(1);
	});
});

describe("restart gating (R3, carried from world-store.test.ts)", () => {
	test("the restart clear lands silent: world row + deletes share one burst", async () => {
		const r = rig();
		liveWorld(r, 100, 0);
		await flush();
		for (let i = 1; i <= 40; i++) r.h.enemyUpserted(enemy(i, i, i));
		await flush();
		// The depleted tower: integrity refills, restarts increments, the
		// whole field clears — one burst, world row first.
		r.setNow(100 * 50 + 50);
		r.h.world(worldRow(101, { restarts: 1n }));
		for (let i = 1; i <= 40; i++) r.h.enemyDeleted(enemy(i, i, i));
		await flush();
		expect(readEnemies(r.db)).toHaveLength(0); // rows still land
		expect(goneEvents(r)).toHaveLength(0); // no kill spray
		// The NEXT live tick's kill bursts.
		r.h.enemyUpserted(enemy(41, 5, 5));
		r.h.enemyDeleted(enemy(41, 5, 5));
		await flush();
		expect(goneEvents(r)).toHaveLength(1);
	});

	test("is order-independent: deletes before the world row still gate", async () => {
		const r = rig();
		liveWorld(r, 100, 3);
		r.h.enemyUpserted(enemy(1, 10, 10));
		await flush();
		r.setNow(100 * 50 + 50);
		r.h.enemyDeleted(enemy(1, 10, 10));
		r.h.world(worldRow(101, { restarts: 4n }));
		await flush();
		expect(goneEvents(r)).toHaveLength(0);
	});

	test("a reset clear (restarts back to 0) gates the same way", async () => {
		const r = rig();
		liveWorld(r, 100, 2);
		r.h.enemyUpserted(enemy(1, 10, 10));
		r.h.enemyUpserted(enemy(2, 20, 20));
		await flush();
		r.setNow(100 * 50 + 50);
		r.h.enemyDeleted(enemy(1, 10, 10));
		r.h.enemyDeleted(enemy(2, 20, 20));
		r.h.world(worldRow(101, { restarts: 0n }));
		await flush();
		expect(goneEvents(r)).toHaveLength(0);
	});

	test("a world row alone never silences the next live kill", async () => {
		const r = rig();
		liveWorld(r, 100, 0);
		r.h.enemyUpserted(enemy(1, 10, 10));
		await flush();
		r.setNow(100 * 50 + 50);
		// Ordinary tick: the world row updates, restarts unchanged — the kill
		// that shares this burst still fires.
		r.h.enemyDeleted(enemy(1, 10, 10));
		r.h.world(worldRow(101, { restarts: 0n }));
		await flush();
		expect(goneEvents(r)).toHaveLength(1);
	});
});

describe("derived rows and their entities", () => {
	test("a motion row is deleted with its entity", async () => {
		const r = rig();
		liveWorld(r, 100);
		r.h.enemyUpserted(enemy(1, 10, 0));
		await flush();
		expect(readMotion(r.db, "enemies:1")).not.toBeNull();
		r.h.enemyDeleted(enemy(1, 10, 0));
		await flush();
		expect(readMotion(r.db, "enemies:1")).toBeNull();
		expect(readEnemies(r.db)).toHaveLength(0);
	});

	test("a same-burst upsert then delete leaves no motion row", async () => {
		const r = rig();
		liveWorld(r, 100);
		// One burst queues the target and deletes the entity: the close must
		// not resurrect the row behind the deleted key.
		r.h.enemyUpserted(enemy(1, 10, 0));
		r.h.enemyDeleted(enemy(1, 10, 0));
		await flush();
		expect(readMotion(r.db, "enemies:1")).toBeNull();
		expect(readEnemies(r.db)).toHaveLength(0);
	});
});

describe("the ring cap", () => {
	test("the ring stays at the token and sheds its tail", async () => {
		const r = rig();
		liveWorld(r, 100);
		await flush();
		for (let i = 0; i < EVENTS.ringCap + 4; i++) {
			r.setNow(100 * 50 + (i + 1) * 50);
			r.h.enemyUpserted(enemy(1000 + i, i, 0));
			r.h.enemyDeleted(enemy(1000 + i, i, 0));
			await flush();
		}
		const events = readEventRows(r.db);
		expect(events).toHaveLength(EVENTS.ringCap);
		// Every burst appended a spawned and a gone event.
		const latest = latestSeq(r.db);
		expect(latest).toBe(2 * (EVENTS.ringCap + 4));
		// The shed tail: no row below the cap's floor.
		for (const event of events) {
			expect(event.seq).toBeGreaterThan(latest - EVENTS.ringCap);
		}
		// since(cursor) walks the survivors oldest-first.
		const window = since(r.db, latest - 3);
		expect(window.map((e) => e.seq)).toEqual([latest - 2, latest - 1, latest]);
	});
});

describe("event positions", () => {
	test("a gone event carries the rendered position, not the row's", async () => {
		const r = rig();
		liveWorld(r, 100);
		r.h.enemyUpserted(enemy(1, 100, 0));
		await flush();
		// A 3-tick stretch: the row says (130, 0), the render is mid-flight.
		r.setNow(100 * 50 + 50);
		r.h.world(worldRow(103));
		r.h.enemyUpserted(enemy(1, 130, 0));
		await flush();
		r.setNow(5125); // halfway along 100→130
		const midRendered = advance(r.db, frameMs(5125)).get("enemies:1");
		expect(midRendered?.x).toBeCloseTo(115, 6);

		r.h.enemyDeleted(enemy(1, 130, 0));
		await flush();
		const gone = goneEvents(r)[0]!;
		expect(gone.kind).toBe("gone");
		// The actor's archetype rides the ring (the W10 debut gate reads it).
		expect(gone.enemyKind).toBe("chaser");
		expect(gone.x).toBeCloseTo(115, 6);
		expect(gone.y).toBe(0);
	});

	test("every event of a burst carries the burst's integrity delta (008 P8)", async () => {
		const r = rig();
		liveWorld(r, 100);
		await flush();
		// A quiet live burst: the delta is 0.
		r.setNow(100 * 50 + 50);
		r.h.enemyUpserted(enemy(1, 100, 0));
		await flush();
		expect(since(r.db, 0).at(-1)?.integrityDelta).toBe(0);
		// The tower takes 7: the burst's events carry -7.
		r.h.world(worldRow(101, { integrity: 93 }));
		r.h.enemyUpserted(enemy(2, 120, 0));
		r.h.enemyDeleted(enemy(2, 120, 0));
		await flush();
		const burst = since(r.db, 1);
		expect(burst.length).toBeGreaterThan(0);
		for (const event of burst) {
			expect(event.integrityDelta).toBeCloseTo(-7, 6);
		}
		// A quiet burst after: the delta returns to 0, not -7 again.
		r.h.enemyUpserted(enemy(3, 140, 0));
		await flush();
		expect(since(r.db, burst.at(-1)?.seq ?? 0).at(-1)?.integrityDelta).toBe(0);
	});

	test("a rolled-back burst does not move the integrity baseline", async () => {
		const r = rig({
			waveStates: () => {
				throw new Error("boom");
			},
		});
		liveWorld(r, 100);
		await flush();
		// The burst rolls back: its world row (93) never lands, and the
		// baseline returns to the pre-burst 100.
		r.h.world(worldRow(101, { integrity: 93 }));
		r.h.waveState(waveState(neutralModifier)); // throws — burst rolls back
		await flush();
		expect(r.h.failedBursts()).toBe(1);
		// The next good burst reports the full -12 against the pre-burst 100.
		r.h.world(worldRow(102, { integrity: 88 }));
		r.h.enemyUpserted(enemy(2, 120, 0));
		await flush();
		const events = since(r.db, 0);
		expect(events.at(-1)?.integrityDelta).toBeCloseTo(-12, 6);
	});
});

describe("modules and swap events", () => {
	test("a program hot-swap appends one swapped event at the module", async () => {
		const r = rig();
		liveWorld(r, 100);
		r.h.moduleUpserted(moduleRow(1, 200, 0));
		await flush();
		r.setNow(100 * 50 + 50);
		r.h.moduleUpserted(moduleRow(1, 200, 0, { programJson: '{"version":2}' }));
		await flush();
		const events = since(r.db, 0);
		expect(events.map((e) => e.kind)).toEqual(["swapped"]);
		// The swap names its actor: the module's id — the position cannot.
		expect(events[0]).toMatchObject({ id: "1", x: 200, y: 0, enemyKind: "" });
		// Re-delivering the same program is not a swap.
		r.h.moduleUpserted(moduleRow(1, 200, 0, { programJson: '{"version":2}' }));
		await flush();
		expect(since(r.db, 0)).toHaveLength(1);
	});
});

describe("the archetype debut exemption", () => {
	test("an applied batch carrying a shield emits exactly that one event", async () => {
		const r = rig();
		r.h.markApplied();
		r.setNow(100);
		r.h.enemyUpserted(enemy(1, 10, 10, { kind: "chaser" }));
		r.h.enemyUpserted(enemy(2, 20, 20, { kind: "shield" }));
		r.h.enemyUpserted(enemy(3, 30, 30, { kind: "shield" }));
		await flush();
		const events = since(r.db, 0);
		expect(events.map((e) => e.kind)).toEqual(["spawned"]);
		expect(events[0]?.enemyKind).toBe("shield");
		expect(events[0]?.id).toBe("2");
		// The debut latches: a later applied batch stays fully silent.
		r.h.markApplied();
		r.setNow(150);
		r.h.enemyUpserted(enemy(4, 40, 40, { kind: "shield" }));
		await flush();
		expect(since(r.db, 0)).toHaveLength(1);
	});
});

describe("one writer per store (R8)", () => {
	test("a second createHandlers on the same store throws", () => {
		const db = createGameStore();
		createHandlers(db, scriptedClock().clock);
		expect(() => createHandlers(db, scriptedClock().clock)).toThrow(
			"a Handlers instance already owns this store",
		);
	});
});

describe("world bookkeeping", () => {
	test("the world row and its stamp land readable", async () => {
		const r = rig();
		liveWorld(r, 100, 5);
		await flush();
		const w = readWorld(r.db);
		expect(w?.tickNo).toBe(100n);
		expect(w?.restarts).toBe(5n);
		expect(r.db.store.getValue("lastWorldAtMs")).toBe(100 * 50);
		expect(readWorldTick(r.db)).toBe(100);
	});
});

// The spawn-time pricing mirror (enemyMeta), porting the three pinned
// pricing blocks of tests/world-store.test.ts:319-457 — the price the
// renderer arcs against is fixed at the entity's intake, from its spawn
// wave and the boundary modifier riding the waveStates row then.
describe("the spawn-time pricing mirror (enemyMeta)", () => {
	test("maxHp prices the SPAWN wave (W7), not the render wave", async () => {
		const r = rig();
		r.h.markApplied();
		r.setNow(50 * 50);
		// The render-time wave is 5 — a decoy.
		r.h.world(worldRow(50, { wave: 5 }));
		r.h.enemyUpserted(enemy(1, 0, 0, { spawnWave: 1, hp: 3 }));
		r.h.enemyUpserted(enemy(2, 0, 0, { spawnWave: 2, hp: 4 }));
		r.h.enemyUpserted(enemy(3, 0, 0, { kind: "tank", spawnWave: 8, hp: 60 }));
		r.h.enemyUpserted(
			enemy(4, 0, 0, { kind: "shield", spawnWave: 8, hp: 150 }),
		);
		r.h.enemyUpserted(enemy(5, 0, 0, { kind: "swarm", spawnWave: 3, hp: 3 }));
		await flush();
		const meta = (id: number) => readEnemyMeta(r.db, enemyKey(BigInt(id)));
		// chaser, wave 1: 3 × 1.30^0 = 3 — the render wave never enters.
		expect(meta(1)?.maxHp).toBeCloseTo(3, 6);
		// chaser, wave 2: 3 × 1.30
		expect(meta(2)?.maxHp).toBeCloseTo(3 * RUST.waveScale, 6);
		// tank, wave 8: 3 × 1.30^7 × 3
		expect(meta(3)?.maxHp).toBeCloseTo(3 * RUST.waveScale ** 7 * 3, 6);
		// shield, wave 8: 3 × 1.30^7 × 8 — the biggest row on the field
		expect(meta(4)?.maxHp).toBeCloseTo(3 * RUST.waveScale ** 7 * 8, 6);
		// swarm, wave 3: 3 × 1.30^2 × 0.5
		expect(meta(5)?.maxHp).toBeCloseTo(3 * RUST.waveScale ** 2 * 0.5, 6);
		// The mirror carries the intake wave, and the frame glyph arcs the
		// price beside the row's own hp.
		expect(meta(4)?.spawnWave).toBe(8);
		const glyph = renderFrame(r.db, frameMs(50 * 50)).entities.find(
			(e) => e.key === "enemies:4",
		)?.glyph;
		expect(glyph).toMatchObject({
			hp: 150,
			maxHp: 3 * RUST.waveScale ** 7 * 8,
		});
	});

	test("the boundary modifier at intake rides the spawn price (006 D2)", async () => {
		const r = rig();
		r.h.markApplied();
		r.setNow(5000);
		// Join mid-wave 2: the surge row riding the waveState prices the
		// spawn, in the same burst as the insert.
		r.h.world(worldRow(100, { wave: 2 }));
		r.h.waveState(
			waveState({ ...neutralModifier, event: { tag: "Surge" }, hpMult: 1.05 }),
		);
		r.h.enemyUpserted(enemy(1, 0, 0, { spawnWave: 2, hp: 5 }));
		await flush();
		expect(readEnemyMeta(r.db, enemyKey(1n))?.maxHp).toBeCloseTo(
			3 * RUST.waveScale * 1.05,
			6,
		);

		// The wave 3 boundary rolls armored — wave-3 spawns price it.
		r.h.waveState(
			waveState({ ...neutralModifier, event: { tag: "Armored" }, hpMult: 1.4 }),
		);
		r.h.world(worldRow(101, { wave: 3 }));
		r.h.enemyUpserted(enemy(2, 0, 0, { kind: "tank", spawnWave: 3, hp: 60 }));
		await flush();
		expect(readEnemyMeta(r.db, enemyKey(2n))?.maxHp).toBeCloseTo(
			3 * RUST.waveScale ** 2 * 3 * 1.4,
			6,
		);

		// A straggler first seen after the roll prices the row that rode its
		// own intake — the mirror keeps no roll history, only the snapshot.
		r.h.enemyUpserted(enemy(3, 0, 0, { spawnWave: 2, hp: 5 }));
		await flush();
		expect(readEnemyMeta(r.db, enemyKey(3n))).toMatchObject({
			maxHp: 3 * RUST.waveScale * 1.4,
			spawnWave: 2,
		});
		expect(readEnemyMeta(r.db, enemyKey(3n))?.spawnModifier.event).toEqual({
			tag: "Armored",
		});

		// The mirror is intake-once: a hurt row re-delivered after the roll
		// never re-prices the entity.
		r.h.enemyUpserted(enemy(1, 4, 0, { spawnWave: 2, hp: 4 }));
		await flush();
		expect(readEnemyMeta(r.db, enemyKey(1n))?.maxHp).toBeCloseTo(
			3 * RUST.waveScale * 1.05,
			6,
		);
		expect(readEnemyMeta(r.db, enemyKey(1n))?.spawnModifier.event).toEqual({
			tag: "Surge",
		});
	});

	test("an elite prices its spawn-time hp (006 P3)", async () => {
		const r = rig();
		r.h.markApplied();
		r.setNow(5000);
		r.h.world(worldRow(100, { wave: 6 }));
		r.h.waveState(waveState({ ...neutralModifier, elites: true }));
		// The elite roll is per-enemy and nowhere derivable: the row arrives
		// full — that IS the max.
		r.h.enemyUpserted(enemy(1, 10, 10, { hp: 20, elite: true }));
		await flush();
		expect(readEnemyMeta(r.db, enemyKey(1n))?.maxHp).toBe(20);
		// Damage lands (a new row, lower hp): the price holds.
		r.h.enemyUpserted(enemy(1, 11, 10, { hp: 12, elite: true }));
		await flush();
		expect(readEnemyMeta(r.db, enemyKey(1n))?.maxHp).toBe(20);

		// A straggler first seen already damaged: the formula (no invented
		// elite factor), floored at the hp the row currently shows.
		r.h.enemyUpserted(enemy(2, 0, 0, { hp: 2, elite: true, spawnWave: 6 }));
		await flush();
		expect(readEnemyMeta(r.db, enemyKey(2n))?.maxHp).toBe(
			Math.max(3 * RUST.waveScale ** 5, 2),
		);

		// The frame glyph falls back to the current hp when the mirror row is
		// missing (a store seeded without it).
		putEnemy(r.db, enemy(9, 0, 0, { hp: 7 }));
		const glyph = renderFrame(r.db, frameMs(5000)).entities.find(
			(e) => e.key === "enemies:9",
		)?.glyph;
		expect(glyph).toMatchObject({ hp: 7, maxHp: 7 });
	});
});
