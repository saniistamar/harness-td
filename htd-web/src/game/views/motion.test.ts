// The motion cases of D6 (008 P5.3, P5.6), driven through the handlers so
// the segments are the real records the bursts write: first appearance,
// continuity across a mid-lerp arrival, server cadence stretch, the hold
// and its recovery, modules, the reset — plus rest-on-stale and the
// clock-free jitter case carried from the pre-cutover world-store suite
// (tests/world-store.test.ts, deleted at the P10.1 switch).

import { describe, expect, test } from "vitest";
import { MOTION } from "../../tokens";
import { frameMs } from "../db/clock";
import { createGameStore, type GameStore, readMotion } from "../db/store";
import { createHandlers, type Handlers } from "../handlers";
import type { MotionRow } from "../schema";
import {
	enemy,
	flush,
	moduleRow,
	scriptedClock,
	worldRow,
} from "../testing/rows";
import { advance, bearingAt, positionAt } from "./motion";

const TICK = MOTION.tickMs;
const SLEW = MOTION.slewMs;

function rig() {
	const db = createGameStore();
	const { clock, set } = scriptedClock();
	return { db, h: createHandlers(db, clock), setNow: set };
}

interface Rig {
	db: GameStore;
	h: Handlers;
	setNow: (ms: number) => void;
}

async function burst(
	r: Rig,
	atMs: number,
	tick: number,
	rows: () => void,
): Promise<void> {
	r.setNow(atMs);
	r.h.world(worldRow(tick));
	rows();
	await flush();
}

/** Appearance at `atMs` (tick 100, at rest), returned with the rig. */
async function appeared(r: Rig, atMs: number, x = 100): Promise<void> {
	await burst(r, 0, 100, () => {});
	r.h.markApplied();
	await burst(r, atMs, 100, () => {
		r.h.enemyUpserted(enemy(1, x, 0));
	});
}

describe("first appearance", () => {
	test("a fresh entity rests at its spawn position", async () => {
		const r = rig();
		await appeared(r, 5000);
		expect(readMotion(r.db, "enemies:1")).toEqual<MotionRow>({
			startX: 100,
			startY: 0,
			targetX: 100,
			targetY: 0,
			sample0: 100,
			sample1: 100,
			startMs: 5000,
			endMs: 5000,
			hold: false,
			prevStartX: 100,
			prevStartY: 0,
			prevStartMs: 5000,
		});
		expect(advance(r.db, frameMs(5000)).get("enemies:1")).toEqual({
			x: 100,
			y: 0,
		});
		expect(advance(r.db, frameMs(6000)).get("enemies:1")).toEqual({
			x: 100,
			y: 0,
		});
	});
});

describe("continuity across a mid-lerp arrival", () => {
	test("the tail of the previous segment plays through to the new start", async () => {
		const r = rig();
		await appeared(r, 5000);
		// A 3-tick stretch applies 50ms after the appearance: a hold (the
		// entity sat at spawn), playing 100→160 over [5050, 5200].
		await burst(r, 5050, 103, () => {
			r.h.enemyUpserted(enemy(1, 160, 0));
		});
		expect(readMotion(r.db, "enemies:1")).toMatchObject({
			hold: true,
			startMs: 5050,
			endMs: 5200,
		});
		// Mid-lerp, the render follows the segment.
		r.setNow(5100);
		expect(advance(r.db, frameMs(5100)).get("enemies:1")?.x).toBeCloseTo(
			120,
			6,
		);

		// The next sample arrives mid-flight (before the segment ends).
		await burst(r, 5100, 104, () => {
			r.h.enemyUpserted(enemy(1, 170, 0));
		});
		const rec = readMotion(r.db, "enemies:1");
		expect(rec).toMatchObject({
			hold: false,
			startMs: 5200,
			endMs: 5200 + (TICK - SLEW), // recovery of the appearance hold
			startX: 160,
			targetX: 170,
		});
		// The arrival changed nothing the frame shows: no pop.
		expect(advance(r.db, frameMs(5100)).get("enemies:1")?.x).toBeCloseTo(
			120,
			6,
		);
		// The tail plays through to the new segment's start.
		expect(advance(r.db, frameMs(5184)).get("enemies:1")?.x).toBeCloseTo(
			153.6,
			6,
		);
		expect(advance(r.db, frameMs(5200)).get("enemies:1")?.x).toBeCloseTo(
			160,
			6,
		);
		expect(advance(r.db, frameMs(5216)).get("enemies:1")?.x).toBeCloseTo(
			160 + 10 * (16 / (TICK - SLEW)),
			6,
		);
	});

	test("two arrivals inside one pending window keep the frames continuous", async () => {
		const r = rig();
		await burst(r, 0, 100, () => {});
		r.h.markApplied();
		// The appearance and a first move: [3800, 3850] plays 0→30.
		await burst(r, 3800, 100, () => {
			r.h.enemyUpserted(enemy(1, 0, 0));
		});
		await burst(r, 3800, 101, () => {
			r.h.enemyUpserted(enemy(1, 30, 0));
		});
		// The second move lands inside the first move's window: its segment
		// stays pending ([3850, 3900], 30→60) and its tail still plays.
		await burst(r, 3820, 102, () => {
			r.h.enemyUpserted(enemy(1, 60, 0));
		});
		const preStep = advance(r.db, frameMs(3829)).get("enemies:1");
		const preApply = advance(r.db, frameMs(3830)).get("enemies:1");
		// The third arrival applies at 3830 — while that tail is still playing.
		await burst(r, 3830, 103, () => {
			r.h.enemyUpserted(enemy(1, 90, 0));
		});
		// No discontinuity: the frame at the apply stamp is unchanged, and
		// the step into it is the tail's own motion (18 units over 30ms).
		const postApply = advance(r.db, frameMs(3830)).get("enemies:1");
		expect(postApply).toEqual(preApply);
		expect((postApply?.x ?? 0) - (preStep?.x ?? 0)).toBeCloseTo(0.6, 6);
	});
});

describe("server cadence stretch", () => {
	test("a 3-tick gap plays at its real speed, not 1 tick", async () => {
		const r = rig();
		await appeared(r, 5000);
		// Tick 101 lands early (mid-... at rest), tick 104 lands mid-flight
		// of a steady segment: steady applies make hold=false, so the
		// duration is the raw server span, 150ms.
		await burst(r, 5040, 101, () => {
			r.h.enemyUpserted(enemy(1, 110, 0));
		}); // hold=true (apply > appearance end), [5040, 5090]
		await burst(r, 5060, 104, () => {
			r.h.enemyUpserted(enemy(1, 170, 0));
		}); // apply < 5090 → back-to-back; prev held → slewed
		const rec = readMotion(r.db, "enemies:1");
		expect(rec).toMatchObject({
			sample0: 101,
			sample1: 104,
			startMs: 5090,
			endMs: 5090 + 3 * TICK - SLEW,
		});
		// Halfway through the stretched segment: 60 units over 3 ticks −slew.
		const mid = 5090 + (3 * TICK - SLEW) / 2;
		r.setNow(mid);
		const x = advance(r.db, frameMs(mid)).get("enemies:1")?.x ?? 0;
		expect(x).toBeCloseTo(110 + 60 / 2, 6);
	});

	test("a stationary sample between two moves keeps the next span true", async () => {
		const r = rig();
		await appeared(r, 5000);
		// Move one: 100→160 over ticks 100→103.
		await burst(r, 5050, 103, () => {
			r.h.enemyUpserted(enemy(1, 160, 0));
		});
		// The idle span: one fresh stationary sample at the same position —
		// the sample chain advances (a replay would keep its target).
		await burst(r, 5100, 105, () => {
			r.h.enemyUpserted(enemy(1, 160, 0));
		});
		expect(readMotion(r.db, "enemies:1")).toMatchObject({
			sample0: 103,
			sample1: 105,
		});
		// Move two lands at tick 108: its duration is the true server span,
		// 3 ticks — not 5 (a frozen chain would stretch the move by the idle
		// span and play it at 1/k speed).
		await burst(r, 5150, 108, () => {
			r.h.enemyUpserted(enemy(1, 220, 0));
		});
		const rec = readMotion(r.db, "enemies:1");
		expect(rec).toMatchObject({ sample0: 105, sample1: 108 });
		expect((rec?.endMs ?? 0) - (rec?.startMs ?? 0)).toBe(3 * TICK);
	});

	test("a steady stream never shortens: the span is the server's", async () => {
		const r = rig();
		await appeared(r, 5000);
		await burst(r, 5040, 101, () => {
			r.h.enemyUpserted(enemy(1, 110, 0));
		});
		// Warm the slew off: one more steady arrival clears the hold mark.
		await burst(r, 5060, 102, () => {
			r.h.enemyUpserted(enemy(1, 120, 0));
		});
		await burst(r, 5070, 105, () => {
			r.h.enemyUpserted(enemy(1, 150, 0));
		});
		const rec = readMotion(r.db, "enemies:1");
		expect(rec).toMatchObject({ sample0: 102, sample1: 105 });
		expect((rec?.endMs ?? 0) - (rec?.startMs ?? 0)).toBe(3 * TICK);
	});
});

describe("the hold and its recovery", () => {
	test("a late arrival rests, then plays, and the next segment recovers", async () => {
		const r = rig();
		await appeared(r, 5000);
		await burst(r, 5010, 101, () => {
			r.h.enemyUpserted(enemy(1, 50, 0));
		}); // hold from the appearance: [5010, 5060]
		await burst(r, 5040, 104, () => {
			r.h.enemyUpserted(enemy(1, 170, 0));
		}); // steady: [5090−? ...] — slewed recovery of the appearance hold
		const recovered = readMotion(r.db, "enemies:1");
		expect(recovered?.hold).toBe(false);

		// A LATE arrival: the previous segment is already over.
		await burst(r, 5300, 105, () => {
			r.h.enemyUpserted(enemy(1, 180, 0));
		});
		const held = readMotion(r.db, "enemies:1");
		expect(held?.hold).toBe(true);
		expect(held?.startMs).toBe(5300);
		expect((held?.endMs ?? 0) - (held?.startMs ?? 0)).toBe(TICK);

		// The gap renders rest at the previous target (no extrapolation).
		r.setNow(5250);
		expect(advance(r.db, frameMs(5250)).get("enemies:1")).toEqual({
			x: 170,
			y: 0,
		});

		// The NEXT segment shortens by the slew token — part of the hold
		// recovered.
		await burst(r, 5320, 106, () => {
			r.h.enemyUpserted(enemy(1, 190, 0));
		});
		const recovering = readMotion(r.db, "enemies:1");
		expect(recovering?.hold).toBe(false);
		expect((recovering?.endMs ?? 0) - (recovering?.startMs ?? 0)).toBe(
			TICK - SLEW,
		);
	});
});

describe("modules", () => {
	test("modules take the same path: rest, hold, lerp", async () => {
		const r = rig();
		await burst(r, 0, 100, () => {
			r.h.moduleUpserted(moduleRow(1, 200, 0));
		});
		r.h.markApplied();
		expect(advance(r.db, frameMs(1000)).get("modules:1")).toEqual({
			x: 200,
			y: 0,
		});

		// A move tick lands in rows; the view follows the row.
		await burst(r, 1010, 101, () => {
			r.h.moduleUpserted(moduleRow(1, 190, 5));
		});
		const rec = readMotion(r.db, "modules:1");
		expect(rec).toMatchObject({ hold: true, startMs: 1010, endMs: 1060 });
		r.setNow(1035);
		expect(advance(r.db, frameMs(1035)).get("modules:1")).toEqual({
			x: 195,
			y: 2.5,
		});
	});
});

describe("the reset", () => {
	test("a respawned id starts a fresh segment, no stale geometry", async () => {
		const r = rig();
		await appeared(r, 5000);
		await burst(r, 5050, 103, () => {
			r.h.enemyUpserted(enemy(1, 160, 0));
		});
		// The reset: restarts increments and the field clears in one burst.
		r.setNow(5060);
		r.h.world(worldRow(104, { restarts: 1n }));
		r.h.enemyDeleted(enemy(1, 160, 0));
		await flush();
		expect(readMotion(r.db, "enemies:1")).toBeNull();

		// A fresh enemy 1 spawns: a first appearance, not a continuation.
		await burst(r, 5070, 105, () => {
			r.h.enemyUpserted(enemy(1, 5, 5));
		});
		expect(readMotion(r.db, "enemies:1")).toEqual<MotionRow>({
			startX: 5,
			startY: 5,
			targetX: 5,
			targetY: 5,
			sample0: 105,
			sample1: 105,
			startMs: 5070,
			endMs: 5070,
			hold: false,
			prevStartX: 5,
			prevStartY: 5,
			prevStartMs: 5070,
		});
	});
});

describe("rest on stale", () => {
	test("a far-future frame rests exactly on the target", async () => {
		const r = rig();
		await appeared(r, 5000);
		await burst(r, 5050, 103, () => {
			r.h.enemyUpserted(enemy(1, 160, 0));
		});
		expect(advance(r.db, frameMs(1e12)).get("enemies:1")).toEqual({
			x: 160,
			y: 0,
		});
	});
});

describe("positionAt units", () => {
	test("hold, zero span, and clamps", () => {
		const row: MotionRow = {
			startX: 0,
			startY: 1,
			targetX: 10,
			targetY: 11,
			sample0: 5,
			sample1: 7,
			startMs: 100,
			endMs: 200,
			hold: true,
			prevStartX: -5,
			prevStartY: 0,
			prevStartMs: 50,
		};
		expect(positionAt(row, frameMs(50))).toEqual({ x: 0, y: 1 }); // before start: hold rests
		expect(positionAt(row, frameMs(100))).toEqual({ x: 0, y: 1 });
		expect(positionAt(row, frameMs(150))).toEqual({ x: 5, y: 6 });
		expect(positionAt(row, frameMs(1e9))).toEqual({ x: 10, y: 11 });
		const zero: MotionRow = { ...row, startMs: 100, endMs: 100, hold: false };
		expect(positionAt(zero, frameMs(150))).toEqual({ x: 10, y: 11 });
		const tail: MotionRow = { ...row, hold: false };
		expect(positionAt(tail, frameMs(75))).toEqual({ x: -2.5, y: 0.5 }); // prev segment
		expect(positionAt(tail, frameMs(100))).toEqual({ x: 0, y: 1 });
	});
});

describe("the clock-free jitter case", () => {
	test("arrivals shifted by a token around the tick never jump a frame", async () => {
		const r = rig();
		await burst(r, 0, 100, () => {});
		r.h.markApplied();
		// Appearance: tick 100, at x=0, stamped at 1000.
		await burst(r, 1000, 100, () => {
			r.h.enemyUpserted(enemy(1, 0, 0));
		});
		// 40 ticks at one unit per tick, arrivals jittered ±SLEW around the
		// nominal cadence.
		for (let k = 1; k <= 40; k++) {
			const jitter = k % 2 === 1 ? SLEW : -SLEW;
			await burst(r, 1000 + k * TICK + jitter, 100 + k, () => {
				r.h.enemyUpserted(enemy(1, k, 0));
			});
		}
		// Frame-sample the whole timeline; the fastest playback moves one
		// unit per (TICK − SLEW) ms, so a frame moves at most this far:
		const frame = 16;
		const bound = frame / (TICK - SLEW) + 1e-9;
		let prev = advance(r.db, frameMs(1000)).get("enemies:1") ?? { x: 0, y: 0 };
		for (let now = 1000 + frame; now <= 1000 + 41 * TICK; now += frame) {
			const cur = advance(r.db, frameMs(now)).get("enemies:1") ?? prev;
			const dx = Math.abs(cur.x - prev.x);
			const dy = Math.abs(cur.y - prev.y);
			expect(Math.hypot(dx, dy)).toBeLessThanOrEqual(bound);
			prev = cur;
		}
		// No extrapolation past the newest sample, ever.
		expect(advance(r.db, frameMs(1e9)).get("enemies:1")).toEqual({
			x: 40,
			y: 0,
		});
	});
});

describe("the continuity soak (P10.5: the property, not examples)", () => {
	// A local mulberry32 — the seeded source stays inside the game tree
	// (the repo's own idiom, but the game tree must not import from
	// arena/fx, which owns the pool's copy).
	const mulberry32 = (seed: number): (() => number) => {
		let a = seed >>> 0;
		return () => {
			a = (a + 0x6d2b79f5) >>> 0;
			let t = a;
			t = Math.imul(t ^ (t >>> 15), t | 1);
			t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
	};

	const SEED = 2026;
	const SCHEDULES = 200;

	test("200 seeded schedules: every frame inside the bound, no pop at any apply stamp, far-future rest on the newest target", async () => {
		// 200 schedules × ~30 bursts of real handler transactions: the
		// soak pays for its own breadth.
		const rand = mulberry32(SEED);
		const frame = 16;

		for (let s = 0; s < SCHEDULES; s++) {
			const r = rig();
			await burst(r, 0, 100, () => {});
			r.h.markApplied();
			const at = (where: string): string =>
				`seed ${SEED} schedule ${s} ${where}`;

			// The walk: one unit per arrival in a randomized (radial)
			// direction, occasional reversals and stationary repeats; spans
			// of 1–4 ticks, stamps jittered ±2·SLEW around the cadence;
			// every third schedule clumps arrivals (2–3 rows inside one
			// burst window), roughly every tenth arrival deletes and the
			// next one respawns.
			const arrivals = 24 + Math.floor(rand() * 12);
			const clumps = s % 3 === 0;
			let x = 0;
			let y = 0;
			let angle = rand() * Math.PI * 2;
			let stamp = 1000 + Math.floor(rand() * TICK);
			let tick = 100;
			let pendingDelete = false;
			let lastX = 0;
			let lastY = 0;
			let firstStamp = stamp;
			let lastStamp = stamp;
			// The schedule's own largest jump (the independent 2-decimal
			// roundings of both axes can push a step past one unit) — the
			// displacement bound is computed from it, not assumed.
			let maxStep = 0;

			for (let k = 0; k < arrivals; k++) {
				tick += 1 + Math.floor(rand() * 4);
				stamp += tick * TICK + Math.round((rand() * 2 - 1) * 2 * SLEW);
				lastStamp = stamp;
				if (k === 0) firstStamp = stamp;

				// (b) no pop: the frame at the apply stamp is unchanged by
				// the burst (the first appearance and a post-delete respawn
				// have no prior frame to protect).
				const pre = advance(r.db, frameMs(stamp)).get("enemies:1");

				if (!pendingDelete && k > 0 && k < arrivals - 2 && rand() < 0.1) {
					// The delete: the row leaves the table; the next arrival
					// respawns a fresh appearance at the walk's position.
					const row = enemy(1, x, y);
					await burst(r, stamp, tick, () => {
						r.h.enemyDeleted(row);
					});
					pendingDelete = true;
					const post = advance(r.db, frameMs(stamp)).get("enemies:1");
					expect(post, at(`delete ${k}`)).toBeUndefined();
					continue;
				}

				if (pendingDelete) {
					pendingDelete = false; // the respawn upsert below
				} else if (rand() < 0.15) {
					// Stationary repeat.
				} else {
					if (rand() < 0.2)
						angle += Math.PI; // a reversal
					else angle += (rand() - 0.5) * 1.2;
					const nextX = Math.round((x + Math.cos(angle)) * 100) / 100;
					const nextY = Math.round((y + Math.sin(angle)) * 100) / 100;
					maxStep = Math.max(maxStep, Math.hypot(nextX - x, nextY - y));
					x = nextX;
					y = nextY;
				}
				const clump = clumps && rand() < 0.3 ? 1 + Math.floor(rand() * 2) : 1;
				for (let c = 0; c < clump; c++) {
					const clumpTick = tick + c;
					await burst(r, stamp, clumpTick, () => {
						r.h.enemyUpserted(enemy(1, x, y));
					});
				}
				tick += clump - 1;
				lastX = x;
				lastY = y;

				const post = advance(r.db, frameMs(stamp)).get("enemies:1");
				if (pre !== undefined) {
					// Continuity to the lerp's own precision: the old tail's
					// endpoint re-lerps at t=1 (a + (b − a) · 1), which carries
					// a ulp of the exact stored start the new record returns —
					// the pop property is exact to 1e-9.
					expect(post, at(`apply ${k}`)).toBeDefined();
					expect(
						Math.hypot((post?.x ?? 0) - pre.x, (post?.y ?? 0) - pre.y),
						at(`apply ${k}`),
					).toBeLessThan(1e-9);
				}
				// The first appearance's own truth: it rests at its spawn.
				else {
					expect(post, at(`appear ${k}`)).toEqual({ x, y });
				}
			}

			// (a) frame-to-frame displacement stays inside the bound across
			// the whole schedule (the tail, the slew recovery, the clumps).
			// The fastest playback is one jump per (TICK − SLEW) ms — a held
			// 1-tick span — and the largest jump the schedule wrote is
			// maxStep.
			const bound = (frame * maxStep) / (TICK - SLEW) + 1e-9;
			let prev = advance(r.db, frameMs(firstStamp)).get("enemies:1");
			for (
				let now = firstStamp + frame;
				now <= lastStamp + 3 * TICK;
				now += frame
			) {
				const cur = advance(r.db, frameMs(now)).get("enemies:1");
				if (prev !== undefined && cur !== undefined) {
					expect(
						Math.hypot(cur.x - prev.x, cur.y - prev.y),
						at(`frame ${now}`),
					).toBeLessThanOrEqual(bound);
				}
				prev = cur;
			}

			// (c) a far-future frame rests exactly on the newest target
			// (after a trailing delete the schedule still ends on a respawn,
			// so the entity is on the board) — to the lerp's own precision,
			// as in (b).
			const rest = advance(r.db, frameMs(1e9)).get("enemies:1");
			expect(rest, at("far future")).toBeDefined();
			expect(
				Math.hypot((rest?.x ?? 0) - lastX, (rest?.y ?? 0) - lastY),
				at("far future"),
			).toBeLessThan(1e-9);
		}
	}, 30000);
});

// The bearing view (008 P8: the nose tick and the closing band read it).
describe("bearingAt", () => {
	test("a moving segment's bearing is its direction; the tail counts", async () => {
		const r = rig();
		await burst(r, 1000, 100, () => {
			r.h.enemyUpserted(enemy(1, 100, 50));
		});
		await burst(r, 1120, 102, () => {
			r.h.enemyUpserted(enemy(1, 300, 90));
		});
		const row = readMotion(r.db, "enemies:1")!;
		// Mid-segment: the bearing runs start → target.
		const mid = bearingAt(row, frameMs(1060));
		expect(mid.dx).toBeCloseTo(200, 6);
		expect(mid.dy).toBeCloseTo(40, 6);
		// Before the segment starts, the previous tail still plays — the
		// bearing plays with it (a new target never pops).
		const tail = bearingAt(row, frameMs(1010));
		expect(tail.dx).toBeGreaterThan(0);
	});

	test("at rest the bearing aims at the tower from the rendered position", async () => {
		const r = rig();
		await burst(r, 1000, 100, () => {
			r.h.enemyUpserted(enemy(1, 120, -40));
		});
		await burst(r, 1060, 102, () => {
			// The same position: a degenerate segment — at rest.
			r.h.enemyUpserted(enemy(1, 120, -40));
		});
		const row = readMotion(r.db, "enemies:1")!;
		const bearing = bearingAt(row, frameMs(1100));
		// The tower sits at (0, 0): the bearing points at it.
		expect(bearing.dx).toBeCloseTo(-120, 6);
		expect(bearing.dy).toBeCloseTo(40, 6);
	});
});
