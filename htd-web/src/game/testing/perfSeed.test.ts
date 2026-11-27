// The perf seed's contracts (008 P8.4, P8.6 retunes 11–14): the `?perf=N`
// gate with its ceiling; the field — 200 rows plus the dramas' actors —
// through the handlers' apply path with capture-span motion segments; the
// dying rung reaching the W1 danger band; and the three dramas (kill,
// leak, swap) shipping staggered through the same apply path.

import { describe, expect, test, vi } from "vitest";
import { borrowGameDb, registerGameDb } from "../../shell/db";
import { MOTION, FX as Tokens, WARNING } from "../../tokens";
import {
	createGameStore,
	readBeams,
	readEnemyMeta,
	readMotionRows,
	readWaveState,
	readWorld,
} from "../db/store";
import { enemyRecord } from "../enemies";
import { since } from "../events";
import { createHandlers } from "../handlers";
import { enemyKey } from "../schema";
import { ArenaSeed, perfSeedCount } from "./perfSeed";
import { flush } from "./rows";

// The seed borrows the created-once service through the entry's seam;
// this file plays the entry: register once, seed through the handlers.
// Fake timers from the start: the seed's drama cadence is interval-driven,
// and the tests step it burst by burst.
vi.useFakeTimers();

const db = createGameStore();
const clock = { now: () => 1000 as never };
registerGameDb({
	db,
	handlers: createHandlers(db, clock as never),
	clock: clock as never,
});

describe("the perf gate", () => {
	test("?perf=N reads the count; no param reads zero", () => {
		expect(perfSeedCount("http://localhost:5173/index.html?perf=200")).toBe(
			200,
		);
		expect(perfSeedCount("http://localhost:5173/index.html")).toBe(0);
		expect(perfSeedCount("http://localhost:5173/index.html?other=1")).toBe(0);
		expect(perfSeedCount("http://localhost:5173/index.html?perf=0")).toBe(0);
	});

	test("the ceiling is the token count", () => {
		expect(perfSeedCount("http://localhost:5173/index.html?perf=99999")).toBe(
			Tokens.perfEntities,
		);
	});
});

describe("the perf seed", () => {
	test("the field lands through the handlers, with motion and meta", async () => {
		window.location.href = "http://localhost:5173/index.html?perf=200";
		await ArenaSeed.maybeSeed();
		await flush();
		const { db: gameDb } = borrowGameDb();
		const store = gameDb.store;
		// The field: 200 synthetic rows plus the two dramas' actors.
		expect(store.getRowIds("enemies")).toHaveLength(Tokens.perfEntities + 2);
		// The tracer field: projectiles and beams ride beside the enemies —
		// the beams plus the kill drama's staged evidence beam.
		expect(store.getRowIds("projectiles")).toHaveLength(Tokens.perfProjectiles);
		expect(store.getRowIds("beams")).toHaveLength(Tokens.perfBeams + 1);
		expect(store.getRowIds("modules")).toHaveLength(4);
		// The world is the arrival scenario's state: wave 9, one restart,
		// the run clock zeroed at issue (019 P5) — no spawn timer, the
		// pressure read retired with it (019 P6.1).
		expect(store.getRow("worlds", "world")?.wave).toBe(9);
		expect(store.getRow("worlds", "world")?.restarts).toBe("1");
		expect(store.getRow("worlds", "world")?.runOrdinal).toBe("1");
		const waveState = readWaveState(gameDb);
		expect(waveState).not.toBeNull();
		// The wave row carries the budget and the slot marks — the board's
		// readouts (019 P6.2).
		expect(waveState?.budget).toBe(84);
		expect(waveState?.slots).toBe(5);
		expect(waveState?.slotReady).toEqual([0, 24, 12, 28, 36]);
		// Every enemy carries a motion segment with a capture-span (retune
		// 11) and a spawn-time mirror row.
		const motions = readMotionRows(gameDb);
		expect(motions).toHaveLength(
			Tokens.perfEntities + 2 + Tokens.perfProjectiles + 4,
		);
		// Every enemy's segment spans the travel span — equal to the
		// re-issue span, so the windows chain in the rendered clock's
		// domain (re-sit round 5: the tick-derived 6s span pinned the
		// field pre-start for the whole capture window).
		for (const [key, row] of motions) {
			if (key.startsWith("enemies:")) {
				expect(row.endMs - row.startMs).toBe(
					Tokens.perfTravelTicks * MOTION.tickMs,
				);
			}
		}
		// The closers seed at ~ring 340 and step at their own speed (120
		// world/s over the segment span): after burst 2 the row reads
		// ~280 and its 120-world/s chain crosses ring 250 inside the
		// capture window.
		const closer = store.getRow("enemies", "1");
		const closerRadius = Math.hypot(
			Number(closer?.x ?? 0),
			Number(closer?.y ?? 0),
		);
		expect(closerRadius).toBeGreaterThan(260);
		expect(closerRadius).toBeLessThan(300);
		const firstKey = store.getRowIds("enemies")[0]!;
		// The mirror prices the spawn-time full health — the authored record
		// hp (019 P6.1) — and holds when the damaged row re-delivers.
		const firstRow = store.getRow("enemies", firstKey);
		expect(readEnemyMeta(gameDb, enemyKey(BigInt(firstKey)))?.maxHp).toBe(
			enemyRecord(String(firstRow?.kind ?? "chaser")).hp,
		);
		expect(Number(firstRow?.hp ?? 0)).toBeLessThanOrEqual(
			readEnemyMeta(gameDb, enemyKey(BigInt(firstKey)))?.maxHp ?? 0,
		);
		// The ring carries the spawns (the arena's FX source); the shield
		// debut rides among them (the W10 banner's capture fuel).
		const events = since(gameDb, 0);
		const spawns = events.filter((event) => event.kind === "spawned");
		expect(spawns).toHaveLength(Tokens.perfEntities + 2);
		expect(spawns.some((event) => event.enemyKind === "shield")).toBe(true);
		// The dying rung shows: some rows sit in the W1 danger band
		// (retune 14).
		const inDanger = store
			.getRowIds("enemies")
			.map((id) => Number(id))
			.filter((id) => {
				const row = store.getRow("enemies", String(id));
				const meta = readEnemyMeta(gameDb, enemyKey(BigInt(id)));
				return (
					row !== null &&
					meta !== null &&
					Number(row.hp) / meta.maxHp <= WARNING.danger / 100
				);
			});
		expect(inDanger.length).toBeGreaterThan(0);
		// The capture probe is stamped for the capture script.
		expect(window.__htdPerfSeed).toBe(Tokens.perfEntities);
	});

	test("the kill, the leak, and the swap ship through the apply path", async () => {
		const { db: gameDb } = borrowGameDb();
		const store = gameDb.store;
		const baselineIntegrity = Number(
			store.getRow("worlds", "world")?.integrity,
		);
		const baselineKills = readWorld(gameDb)?.kills ?? 0n;
		// ~0.6s: the kill drama — a beam ends at the gone point and the
		// Board moves with the mark (kills +1, resource +20).
		await vi.advanceTimersByTimeAsync(700);
		await flush();
		// ~0.85s: the leak drama — the tower takes 8, a hostile dies at the
		// rim contact.
		await vi.advanceTimersByTimeAsync(400);
		await flush();
		// ~1.05s: the swap drama — module 1's staged program goes live.
		await vi.advanceTimersByTimeAsync(400);
		await flush();
		vi.useRealTimers();
		const events = since(gameDb, 0);
		const gone = events.filter((event) => event.kind === "gone");
		expect(gone).toHaveLength(2);
		// The leak: near the tower, its burst carrying the -8.
		const leak = gone.find((event) => Math.hypot(event.x, event.y) <= 90);
		expect(leak?.integrityDelta).toBeCloseTo(-8, 6);
		// The kill: its gone position matches the staged beam's far end.
		const killBeam = readBeams(gameDb).find(
			(beam) => beam.id === BigInt(Tokens.perfBeams + 1),
		);
		expect(killBeam).toBeDefined();
		const kill = gone.find(
			(event) =>
				event.x === (killBeam?.x2 ?? Number.NaN) &&
				event.y === (killBeam?.y2 ?? Number.NaN),
		);
		expect(kill).toBeDefined();
		expect(kill?.integrityDelta ?? 0).toBe(0);
		// The swap: module 1's program went live.
		expect(events.some((event) => event.kind === "swapped")).toBe(true);
		// The tower actually took the hit.
		const integrity = Number(store.getRow("worlds", "world")?.integrity);
		expect(integrity).toBe(baselineIntegrity - 8);
		// The kill's payoff moved the Board with the mark (re-sit retune 5).
		expect(readWorld(gameDb)?.kills).toBe(baselineKills + 1n);
		expect(readWorld(gameDb)?.resource).toBe(260);
	});

	test("a live store is never re-seeded", async () => {
		window.location.href = "http://localhost:5173/index.html?perf=200";
		const { db: gameDb } = borrowGameDb();
		const store = gameDb.store;
		const before = store.getRowIds("enemies").length;
		await ArenaSeed.maybeSeed();
		await flush();
		expect(store.getRowIds("enemies")).toHaveLength(before);
	});
});
