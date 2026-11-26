import { describe, expect, it } from "vitest";
import type { Enemy, Module, WaveState } from "../src/module_bindings/types";
import { Viewport, WorldStore } from "../src/state/world-store";
import { RUST } from "../src/tokens";

let nowMs = 1000;
const clock = () => ++nowMs * 100;

/** Drain the transaction-dispatch microtasks the store defers to (R3's
 *  batch decision runs after a dispatch's last callback). Two hops: the
 *  first lets a queued finalize run, the second lets its effects land. */
const flush = async (): Promise<void> => {
	await Promise.resolve();
	await Promise.resolve();
};

function enemy(
	id: number,
	x: number,
	y: number,
	kind = "chaser",
	hp = 3,
	spawnWave = 1,
): Enemy {
	return {
		id: BigInt(id),
		identity: {},
		kind,
		x,
		y,
		hp,
		r: kind === "tank" ? 14 : 10,
		speed: 0.6,
		spawnWave,
	} as unknown as Enemy;
}

function module(id: number, x: number, y: number, mode = "nearest"): Module {
	return {
		id,
		identity: {},
		x,
		y,
		heading: 0,
		targetMode: mode,
		programJson: '{"version":1}',
		pendingJson: "",
		frameNode: "",
		frameKey: "",
		frameTicks: 0,
		frameDeg: 0,
		frameT: 0,
		frameCond: false,
		frameProjectile: "bolt",
		frameMode: "nearest",
		frameTx: 0,
		frameTy: 0,
		restarting: false,
		latch: "[]",
		currentNode: "",
	} as unknown as Module;
}

function worldRow(tickNo: number, wave = 1, restarts = 0): never {
	return {
		identity: {},
		integrity: 100,
		resource: 30,
		wave,
		highestWave: wave,
		tickNo: BigInt(tickNo),
		oracleDegraded: false,
		nextId: 1,
		nextModuleId: 1,
		spawnInterval: 40,
		enemyHp: 3,
		enemySpeed: 0.8,
		lastTickAt: {},
		pauseSkips: 0,
		restarts,
		kills: 0,
		waveKills: 0,
		waveTicksLeft: 1200,
	} as never;
}

describe("world store interpolation", () => {
	it("inserts at rest and lerps between two server states", () => {
		const store = new WorldStore({}, clock);
		store.enemyUpserted(enemy(1, 100, 0));
		nowMs = 1100; // the row that moved it
		store.enemyUpserted(enemy(1, 110, 0));
		const view = store.enemies.get(1n)!;
		expect([view.prevX, view.curX]).toEqual([100, 110]);

		// Half a tick after the update: halfway along the vector.
		const pos = WorldStore.position(view, 1, view.stamp + 25);
		expect(pos.x).toBeCloseTo(105, 5);
		expect(pos.y).toBe(0);

		// A full tick later: resting exactly on the new row.
		expect(WorldStore.position(view, 1, view.stamp + 50).x).toBeCloseTo(110, 5);
		// Clamp: alpha never runs ahead of the tick budget.
		expect(WorldStore.position(view, 1, view.stamp + 500).x).toBeCloseTo(
			110,
			5,
		);
	});

	it("lerps over the real server tick span (W9): dropped updates play at 1×", () => {
		const store = new WorldStore({}, clock);
		store.setWorld(worldRow(100));
		store.enemyUpserted(enemy(1, 100, 0));
		// Three ticks pass with no updates (a dropped batch), then the row lands.
		store.setWorld(worldRow(103));
		nowMs = 1100;
		store.enemyUpserted(enemy(1, 130, 0)); // 30 units over 3 ticks
		const view = store.enemies.get(1n)!;
		expect(view.spanTicks).toBe(3);

		// One server tick's worth of wall time after the update: a third of the
		// distance — not half (the old fixed-50ms window played this at 2×).
		const pos = WorldStore.position(view, 1, view.stamp + 50);
		expect(pos.x).toBeCloseTo(110, 5);
		// The full span: resting exactly on the new row.
		expect(WorldStore.position(view, 1, view.stamp + 150).x).toBeCloseTo(
			130,
			5,
		);
		// Clamped: never ahead of the rows.
		expect(WorldStore.position(view, 1, view.stamp + 5000).x).toBeCloseTo(
			130,
			5,
		);
	});

	it("rests on cur when the world is stale (paused world never drifts)", () => {
		const store = new WorldStore({}, clock);
		store.enemyUpserted(enemy(1, 0, 5));
		const view = store.enemies.get(1n)!;
		expect(WorldStore.position(view, 1, 1e12)).toEqual({ x: 0, y: 5 });
	});

	it("estimates velocity from the stored pair", () => {
		const store = new WorldStore({}, clock);
		store.enemyUpserted(enemy(2, 10, 10));
		store.enemyUpserted(enemy(2, 13, 9));
		expect(WorldStore.velocity(store.enemies.get(2n)!)).toEqual({
			vx: 3,
			vy: -1,
		});
	});

	it("prunes aged effects", async () => {
		const store = new WorldStore({}, clock);
		store.setLive(true);
		await flush();
		store.enemyUpserted(enemy(4, 1, 2));
		const view = store.enemies.get(4n)!;
		store.enemyDeleted(enemy(4, 1, 2));
		await flush();
		const burst = store.bursts[0];
		store.prune(Math.max(view.stamp, burst.stamp) + 10_000);
		expect(store.bursts).toHaveLength(0);
		expect(store.spawnPulses).toHaveLength(0);
	});

	it("keeps module positions strictly from rows", () => {
		const store = new WorldStore({}, clock);
		store.moduleUpserted(module(1, 200, 0));
		const view = store.modules.get(1)!;
		expect(WorldStore.position(view, 1, view.stamp + 50)).toEqual({
			x: 200,
			y: 0,
		});
		// A move tick lands in rows; the view follows the row, never an intent.
		store.moduleUpserted(module(1, 190, 5));
		expect(WorldStore.position(view, 0.5, view.stamp + 25)).toEqual({
			x: 195,
			y: 2.5,
		});
	});
});

describe("application-mode gating (W8)", () => {
	it("starts silent: the first subscription batch spawns no pulses or bursts", () => {
		const store = new WorldStore({}, clock);
		expect(store.live).toBe(false);
		store.enemyUpserted(enemy(1, 10, 10));
		store.enemyUpserted(enemy(2, 20, 20));
		store.enemyDeleted(enemy(1, 10, 10));
		expect(store.spawnPulses).toHaveLength(0);
		expect(store.bursts).toHaveLength(0);
		expect(store.enemies.size).toBe(1); // rows still land
	});

	it("resumed delete batches remove silently until onApplied", async () => {
		const store = new WorldStore({}, clock);
		store.setLive(true);
		await flush();
		store.enemyUpserted(enemy(5, 30, 30));
		// A reconnect: effects silence, then the reset batch deletes rows.
		store.setLive(false);
		store.enemyDeleted(enemy(5, 30, 30));
		await flush();
		expect(store.bursts).toHaveLength(0);
		// Applied again: the applied event and the batch's row callbacks share
		// one dispatch — its deletes land silently (W8), then live ticks burst.
		store.setLive(true);
		store.enemyUpserted(enemy(6, 40, 40));
		store.enemyDeleted(enemy(6, 40, 40));
		await flush();
		expect(store.bursts).toHaveLength(0);
		// The NEXT dispatch is a live tick: effects fire again.
		store.enemyUpserted(enemy(7, 50, 50));
		store.enemyDeleted(enemy(7, 50, 50));
		await flush();
		expect(store.bursts).toHaveLength(1);
		expect(store.spawnPulses).toHaveLength(2); // enemy 5 pulsed while live, then 7
	});
});

describe("restart-clear gating (R3)", () => {
	it("the restart clear lands silent: world row + deletes share one transaction", async () => {
		const gone: number[] = [];
		const store = new WorldStore(
			{ onEnemyGone: (e) => gone.push(Number(e.id)) },
			clock,
		);
		store.setLive(true);
		store.setWorld(worldRow(100, 4, 0));
		await flush();
		for (let i = 1; i <= 40; i++)
			store.enemyUpserted(enemy(i, i, i, "chaser", 5));
		expect(store.enemies.size).toBe(40);
		// The depleted tower: integrity refills, restarts increments, the whole
		// field clears — one tick, one transaction, world row first.
		store.setWorld(worldRow(101, 4, 1));
		for (let i = 1; i <= 40; i++) store.enemyDeleted(enemy(i, i, i));
		await flush();
		expect(store.enemies.size).toBe(0); // rows still land
		expect(store.bursts).toHaveLength(0); // no kill-burst spray (F15)
		expect(gone).toHaveLength(0);
		// The loss flash + banner carry the beat; the NEXT tick's kills burst.
		store.enemyUpserted(enemy(41, 5, 5));
		store.enemyDeleted(enemy(41, 5, 5));
		await flush();
		expect(store.bursts).toHaveLength(1);
		expect(gone).toEqual([41]);
	});

	it("is order-independent: deletes before the world row still gate", async () => {
		const store = new WorldStore({}, clock);
		store.setLive(true);
		store.setWorld(worldRow(100, 2, 3));
		await flush();
		store.enemyUpserted(enemy(1, 10, 10));
		// The server's table serialization puts the deletes first this time.
		store.enemyDeleted(enemy(1, 10, 10));
		store.setWorld(worldRow(101, 2, 4));
		await flush();
		expect(store.bursts).toHaveLength(0);
	});

	it("a reset clear (restarts back to 0) gates the same way", async () => {
		const store = new WorldStore({}, clock);
		store.setLive(true);
		store.setWorld(worldRow(100, 3, 2));
		await flush();
		store.enemyUpserted(enemy(1, 10, 10));
		store.enemyUpserted(enemy(2, 20, 20));
		// reset_world: the field clears and `restarts` returns to 0 in one batch.
		store.enemyDeleted(enemy(1, 10, 10));
		store.enemyDeleted(enemy(2, 20, 20));
		store.setWorld(worldRow(0, 1, 0));
		await flush();
		expect(store.bursts).toHaveLength(0);
	});

	it("a world row alone never silences the next live kill", async () => {
		const store = new WorldStore({}, clock);
		store.setLive(true);
		store.setWorld(worldRow(100, 1, 0));
		await flush();
		store.enemyUpserted(enemy(1, 10, 10));
		// Ordinary tick: the world row updates (tickNo), restarts unchanged —
		// the kill that shares this tick bursts like any other.
		store.enemyDeleted(enemy(1, 10, 10));
		store.setWorld(worldRow(101, 1, 0));
		await flush();
		expect(store.bursts).toHaveLength(1);
	});
});

describe("client mirrors", () => {
	it("selects the target like ModuleReader::select", () => {
		const store = new WorldStore({}, clock);
		store.moduleUpserted(module(1, 200, 0));
		const mod = store.modules.get(1)!.row;

		// nearest to the module (200,0)
		store.enemyUpserted(enemy(1, 210, 0, "chaser", 5));
		store.enemyUpserted(enemy(2, 100, 0, "chaser", 1));
		expect(store.selectedTarget(mod)?.id).toBe(1n);

		// strongest = highest hp
		const strongestMod = { ...mod, targetMode: "strongest" } as Module;
		expect(store.selectedTarget(strongestMod)?.id).toBe(1n);

		// advanced = closest to the tower
		const advancedMod = { ...mod, targetMode: "advanced" } as Module;
		expect(store.selectedTarget(advancedMod)?.id).toBe(2n);

		// ties break on lower id
		store.enemyUpserted(enemy(3, 210, 0, "chaser", 5));
		expect(store.selectedTarget(strongestMod)?.id).toBe(1n);
	});

	it("prices max hp from the SPAWN wave (W7), not the render wave", () => {
		const store = new WorldStore({}, clock);
		store.setWorld(worldRow(50, 5)); // the render-time wave is 5 — a decoy
		// chaser spawned in wave 1: 3 × 1.30^0 = 3; the old render-time mirror
		// would have priced 3 × 1.30^4 ≈ 8.57 — the rings lied at boundaries.
		expect(store.maxHp(enemy(1, 0, 0, "chaser", 3, 1))).toBeCloseTo(3, 6);
		// chaser spawned in wave 2: 3 × 1.30
		expect(store.maxHp(enemy(2, 0, 0, "chaser", 4, 2))).toBeCloseTo(
			3 * RUST.waveScale,
			6,
		);
		// tank spawned in wave 8: 3 × 1.30^7 × 3
		expect(store.maxHp(enemy(3, 0, 0, "tank", 60, 8))).toBeCloseTo(
			3 * RUST.waveScale ** 7 * 3,
			6,
		);
		// shield spawned in wave 8: 3 × 1.30^7 × 8 — the biggest row on the field
		expect(store.maxHp(enemy(4, 0, 0, "shield", 150, 8))).toBeCloseTo(
			3 * RUST.waveScale ** 7 * 8,
			6,
		);
		// swarm, wave 3: 3 × 1.30^2 × 0.5
		expect(store.maxHp(enemy(5, 0, 0, "swarm", 3, 3))).toBeCloseTo(
			3 * RUST.waveScale ** 2 * 0.5,
			6,
		);
	});

	// ---- 006 D2/P3: the boundary rolls ride the pricing ----

	it("prices max hp with the spawn wave's boundary modifier (006 D2)", async () => {
		const store = new WorldStore({}, clock);
		// Join mid-wave 2: the live row prices the current wave even before
		// its attribution microtask drains.
		store.setWorld(worldRow(100, 2));
		store.setWaveState(
			modifier("Surge", { interval: 1.6, hp: 1.05, speed: 0.95 }),
		);
		// surge wave 2 chaser: 3 × 1.30 × 1.05
		expect(store.maxHp(enemy(1, 0, 0, "chaser", 5, 2))).toBeCloseTo(
			3 * RUST.waveScale * 1.05,
			6,
		);
		await flush(); // the join's roll is now attributed to wave 2

		// The wave 3 boundary rolls armored — attributed to wave 3 at dispatch
		// end, whichever order the rows landed in.
		store.setWaveState(
			modifier("Armored", { interval: 0.9, hp: 1.4, speed: 0.75 }),
		);
		store.setWorld(worldRow(101, 3));
		await flush();
		// wave-3 tank: 3 × 1.30^2 × 3 × 1.4
		expect(store.maxHp(enemy(2, 0, 0, "tank", 60, 3))).toBeCloseTo(
			3 * RUST.waveScale ** 2 * 3 * 1.4,
			6,
		);
		// An old straggler from before the roll keeps its own wave's price:
		// the wave-2 surge entry still prices wave-2 spawns.
		expect(store.maxHp(enemy(3, 0, 0, "chaser", 5, 2))).toBeCloseTo(
			3 * RUST.waveScale * 1.05,
			6,
		);
		// Pre-connect wave-1 rows (never seen rolling, not the current wave)
		// price neutral rather than inventing a roll.
		expect(store.maxHp(enemy(4, 0, 0, "chaser", 3, 1))).toBeCloseTo(3, 6);

		// The same roll re-delivered every tick is not a new boundary.
		store.setWaveState(
			modifier("Armored", { interval: 0.9, hp: 1.4, speed: 0.75 }),
		);
		await flush();
		// The wave-4 roll re-prices nothing retroactively: wave 3 keeps 1.4.
		store.setWaveState(
			modifier("None", { interval: 1.02, hp: 1.1, speed: 0.97 }),
		);
		store.setWorld(worldRow(102, 4));
		await flush();
		expect(store.maxHp(enemy(2, 0, 0, "tank", 60, 3))).toBeCloseTo(
			3 * RUST.waveScale ** 2 * 3 * 1.4,
			6,
		);
	});

	it("prices elite rows from their spawn-time hp (006 P3)", async () => {
		const store = new WorldStore({}, clock);
		store.setWorld(worldRow(100, 6));
		store.setWaveState(modifier("None", { elites: true }));
		// An elite spawning at 20 hp: the row arrives full — that IS the max
		// (the elite roll is per-enemy and nowhere derivable).
		// Test fixture completing the row shape the helper predates (elite).
		const elite = {
			...enemy(1, 10, 10, "chaser", 20, 6),
			elite: true,
		} as unknown as Enemy;
		store.enemyUpserted(elite);
		expect(store.maxHp(elite)).toBe(20);
		// Damage lands (a new row object, lower hp): the price holds.
		nowMs += 1;
		const hurt = { ...elite, hp: 12 } as Enemy;
		store.enemyUpserted(hurt);
		expect(store.maxHp(hurt)).toBe(20);

		// A straggler first seen already damaged: the formula (no invented
		// elite factor), floored at the hp the row currently shows.
		const straggler = {
			...enemy(2, 0, 0, "chaser", 2, 6),
			elite: true,
		} as unknown as Enemy;
		const base = 3 * RUST.waveScale ** 5;
		expect(store.maxHp(straggler)).toBe(Math.max(base, 2));
	});
});

/** A boundary roll row (006 D2) with the test naming only what matters. */
function modifier(
	event: string,
	{
		interval = 1,
		hp = 1,
		speed = 1,
		elites = false,
	}: { interval?: number; hp?: number; speed?: number; elites?: boolean },
): WaveState {
	return {
		identity: {},
		spawnTimer: 2,
		waveTimer: 1200,
		modifier: {
			event: { tag: event },
			spawnIntervalMult: interval,
			hpMult: hp,
			speedMult: speed,
			mixShift: [0, 0, 0],
			elites,
		},
		elitesSpawned: 0,
	} as unknown as WaveState;
}

describe("viewport", () => {
	it("centers the tower and scales the arena to fit", () => {
		const vp = new Viewport();
		vp.fit(1000, 500);
		expect(vp.cx).toBe(500);
		expect(vp.cy).toBe(250);
		expect(vp.scale).toBeCloseTo(500 / (2 * (800 + 110)), 6);
		// Tower center maps to the canvas center; rim lands inside.
		expect(vp.toScreenX(0)).toBe(500);
		expect(vp.toScreenY(0)).toBe(250);
		expect(vp.toScreenX(800)).toBeLessThan(1000);
		// y-up: positive world y maps above center.
		expect(vp.toScreenY(100)).toBeLessThan(250);
		expect(vp.len(100)).toBeCloseTo(100 * vp.scale, 9);
	});

	it("round-trips screen points through world space (W12 click-to-place)", () => {
		const vp = new Viewport();
		vp.fit(1000, 500);
		const sx = vp.toScreenX(321.5);
		const sy = vp.toScreenY(-87.25);
		expect(vp.toWorldX(sx)).toBeCloseTo(321.5, 6);
		expect(vp.toWorldY(sy)).toBeCloseTo(-87.25, 6);
	});
});
