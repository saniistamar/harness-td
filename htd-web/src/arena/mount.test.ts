// The arena loop's contracts (008 P8.2, P8.5): the pause on hidden, the
// resume beat (the clamped delta, the capped catch-up, a tab restore), R4
// self-supervision (one ProcessDied, no auto-restart), the resize with
// the device pixel ratio, and the click path gated on placement.

import { describe, expect, test } from "vitest";

import type { FrameMs } from "../game/db/clock";
import { createGameStore } from "../game/db/store";
import { createHandlers } from "../game/handlers";
import type { EventRow } from "../game/schema";
import {
	enemy,
	flush,
	scriptedClock,
	towerRow,
	worldRow,
} from "../game/testing/rows";
import { Message } from "../message";
import { createArenaLoop, type LoopDeps } from "./mount";
import { stubContext } from "./stub-context";

interface Rig {
	loop: ReturnType<typeof createArenaLoop>;
	canvas: { width: number; height: number };
	ctx: ReturnType<typeof stubContext>;
	requests: Array<(t: number) => void>;
	/** The handles tick() canceled — pending = scheduled − canceled. */
	canceled: unknown[];
	emit: Message[];
	/** The sound seam's calls: the batch and the stamp, as the loop saw
	 *  them. */
	sounds: Array<{ events: ReadonlyArray<EventRow>; now: FrameMs }>;
	clock: ReturnType<typeof scriptedClock>["clock"];
	setClock: (ms: number) => void;
	setHidden: (hidden: boolean) => void;
	db: ReturnType<typeof createGameStore>;
}

/** The rig's pending rAF callbacks: scheduled minus canceled. */
const pendingCount = (r: Rig): number => r.requests.length - r.canceled.length;

const rig = (
	options: { ctxThrowAt?: number; camera?: LoopDeps["camera"] } = {},
): Rig => {
	const db = createGameStore();
	const { clock, set } = scriptedClock();
	const canvas = {
		width: 0,
		height: 0,
		style: {},
		getBoundingClientRect: () => ({
			left: 0,
			top: 0,
			width: 1512,
			height: 900,
		}),
	};
	let frames = 0;
	const ctx = stubContext({
		beforeOp: (op) => {
			if (op !== "fillRect") return;
			frames += 1;
			if (options.ctxThrowAt !== undefined && frames >= options.ctxThrowAt) {
				throw new Error("the context died");
			}
		},
	});
	const requests: Array<(t: number) => void> = [];
	const canceled: unknown[] = [];
	const emit: Message[] = [];
	const sounds: Array<{ events: ReadonlyArray<EventRow>; now: FrameMs }> = [];
	let hidden = false;
	const deps: LoopDeps = {
		db,
		clock,
		processName: "arena",
		requestFrame: (callback) => {
			requests.push(callback);
			return requests.length;
		},
		cancelFrame: (handle) => {
			canceled.push(handle);
		},
		hidden: () => hidden,
		reduced: () => false,
		size: () => ({ width: 1512, height: 900 }),
		dpr: () => 1,
		ctx,
		canvas: canvas as unknown as HTMLCanvasElement,
		died: (name) => Message.ProcessDied({ name }),
		picked: (pick) =>
			pick.kind === "tower"
				? Message.SelectedTower({ id: pick.id })
				: Message.SelectedEnemy({ id: pick.id }),
		emit: (message) => emit.push(message),
		sound: (events, now) => {
			sounds.push({ events, now });
		},
		...(options.camera !== undefined ? { camera: options.camera } : {}),
	};
	const loop = createArenaLoop(deps, "stage");
	return {
		loop,
		canvas,
		ctx,
		requests,
		canceled,
		emit,
		sounds,
		clock,
		setClock: set,
		setHidden: (value) => {
			hidden = value;
		},
		db,
	};
};

/** Seed a live world so the loop's reads have shape; the handlers return
 *  so a test can seed more rows on the same store. */
const seedWorld = async (
	r: Rig,
): Promise<ReturnType<typeof createHandlers>> => {
	const handlers = createHandlers(r.db, r.clock);
	handlers.markApplied();
	r.setClock(100 * 50);
	handlers.world(worldRow(100));
	await flush();
	return handlers;
};

describe("the arena loop", () => {
	test("each frame advances and paints through the painter", async () => {
		const r = rig();
		await seedWorld(r);
		r.loop.start();
		expect(r.requests).toHaveLength(1);
		r.setClock(100 * 50 + 16);
		r.requests[0]?.(0);
		// The DPR transform, then the painter's ground.
		expect(r.ctx.calls[0]?.op).toBe("setTransform");
		expect(r.ctx.calls.some((call) => call.op === "fillRect")).toBe(true);
		// The loop re-arms itself.
		expect(r.requests).toHaveLength(2);
	});

	test("the pause on hidden skips the frame without painting", async () => {
		const r = rig();
		await seedWorld(r);
		r.loop.start();
		const before = r.requests.length;
		r.setHidden(true);
		r.setClock(100 * 50 + 5000);
		r.requests[before - 1]?.(0);
		expect(r.ctx.calls.some((call) => call.op === "fillRect")).toBe(false);
	});

	test("a tab restore does not double the loop: one pending rAF after N cycles", async () => {
		const r = rig();
		await seedWorld(r);
		r.loop.start();
		expect(pendingCount(r)).toBe(1);
		// The restore path: hide with a callback queued, then the
		// visibilitychange resume runs a synchronous frame while the parked
		// callback is still queued — N cycles, and the steady state stays
		// ONE pending driver (retune 1).
		r.setHidden(true);
		for (let cycle = 0; cycle < 12; cycle += 1) {
			// The parked callback fires (browsers run it through the hide).
			r.requests.at(-1)?.(0);
			// The resume's synchronous frame lands on top of it.
			r.setClock(100 * 50 + 16 * (cycle + 1));
			r.loop.frame(r.clock.now());
		}
		expect(pendingCount(r)).toBe(1);
	});

	test("a tab restore clamps: the gap paints once and replays nothing", async () => {
		const r = rig();
		// A kill event five seconds before the restore — older than the
		// catch-up token, so the gap is never replayed.
		const handlers = createHandlers(r.db, r.clock);
		handlers.markApplied();
		r.setClock(100 * 50);
		handlers.world(worldRow(100));
		await flush();
		r.setClock(3000);
		handlers.world(worldRow(100, { health: 90 }));
		handlers.enemyUpserted(enemy(1, 400, 0));
		handlers.enemyDeleted(enemy(1, 400, 0));
		await flush();
		r.loop.start();
		// The pre-gap frame consumes the ring up to the kill's burst.
		r.setClock(3100);
		r.requests[0]?.(0);
		const burstBefore = r.loop.fx.marks.bursts().length;
		expect(burstBefore).toBeGreaterThan(0);
		const paintsBefore = r.ctx.calls.filter(
			(call) => call.op === "fillRect",
		).length;
		// Hidden across the gap: the stage holds (nothing runs).
		r.setHidden(true);
		r.setClock(9000);
		r.requests.at(-1)?.(0);
		expect(r.ctx.calls.filter((call) => call.op === "fillRect")).toHaveLength(
			paintsBefore,
		);
		// The restore: one frame paints, the mark aged out — the gap was
		// never replayed.
		r.setHidden(false);
		r.setClock(9100);
		r.requests.at(-1)?.(0);
		expect(r.ctx.calls.filter((call) => call.op === "fillRect")).toHaveLength(
			paintsBefore + 1,
		);
		expect(r.loop.fx.marks.bursts()).toHaveLength(0);
	});

	test("a frame defect dies once: one ProcessDied, no auto-restart (R4)", async () => {
		const r = rig({ ctxThrowAt: 1 });
		await seedWorld(r);
		r.loop.start();
		r.setClock(100 * 50 + 16);
		r.requests[0]?.(0);
		expect(r.emit).toEqual([Message.ProcessDied({ name: "arena" })]);
		const requests = r.requests.length;
		// A later frame is a no-op: the loop ended.
		r.requests.at(-1)?.(0);
		expect(r.requests.length).toBe(requests);
		expect(r.emit).toHaveLength(1);
	});

	test("resize applies the device pixel ratio to the backing store", () => {
		const r = rig();
		r.loop.resize();
		expect(r.canvas.width).toBe(1512);
		expect(r.canvas.height).toBe(900);
	});

	test("the click picks the nearest body under the cursor (027 R7)", async () => {
		const r = rig();
		const handlers = await seedWorld(r);
		r.setClock(100 * 50 + 16);
		handlers.towerUpserted(towerRow(1, 200, 0));
		handlers.enemyUpserted(enemy(1, -200, 0));
		await flush();
		r.loop.start();
		// One frame renders: the pick reads the last projection.
		r.requests[0]?.(0);
		// The tower at world (200, 0) sits right of the core on screen.
		const vpScale = 900 / (2 * (800 + 110));
		const towerX = 756 + 200 * vpScale;
		expect(r.loop.click(towerX, 450)).toEqual({ kind: "tower", id: 1 });
		// The enemy at world (-200, 0) sits left of the core.
		const enemyX = 756 - 200 * vpScale;
		expect(r.loop.click(enemyX, 450)).toEqual({ kind: "enemy", id: "1" });
		// A click on nothing emits nothing — the selection stays.
		expect(r.loop.click(10, 10)).toBeNull();
	});

	test("the sound seam hands over the batch and the frame it drew", async () => {
		const r = rig();
		const handlers = await seedWorld(r);
		r.setClock(2000);
		handlers.enemyUpserted(enemy(1, 400, 0));
		handlers.enemyDeleted(enemy(1, 400, 0));
		await flush();
		r.loop.start();
		r.setClock(100 * 50 + 16);
		r.requests[0]?.(0);
		const last = r.sounds.at(-1);
		expect(last).toBeDefined();
		// The batch carries the kill, and the stamp is the frame's own.
		expect(last?.events.some((event) => event.kind === "gone")).toBe(true);
		expect(last?.now).toBe(r.clock.now());
	});

	test("a dead loop's frozen canvas emits nothing (retune 3)", async () => {
		const r = rig({ ctxThrowAt: 1 });
		await seedWorld(r);
		r.loop.start();
		// The first frame dies on the poisoned context (R4).
		r.setClock(100 * 50 + 16);
		r.requests[0]?.(0);
		expect(r.emit).toEqual([Message.ProcessDied({ name: "arena" })]);
		// Dead or not, the frozen canvas never picks.
		expect(r.loop.click(756, 450)).toBeNull();
	});

	test("the camera override reframes each frame on its point (027 D12)", async () => {
		const r = rig({ camera: () => ({ x: 200, y: 0 }) });
		const handlers = await seedWorld(r);
		handlers.towerUpserted(towerRow(1, 200, 0));
		await flush();
		r.loop.start();
		r.setClock(100 * 50 + 16);
		r.requests[0]?.(0);
		// The Tower the camera centres sits at the element's center — the
		// pick reads it there, where the locked camera would read the core.
		expect(r.loop.click(756, 450)).toEqual({ kind: "tower", id: 1 });
		// The camera rides its point: the Tower moved, the frame follows.
		handlers.towerUpserted(towerRow(1, 60, -40));
		await flush();
		r.setClock(100 * 50 + 32);
		r.requests.at(-1)?.(0);
		expect(r.loop.click(756, 450)).toEqual({ kind: "tower", id: 1 });
	});
});
