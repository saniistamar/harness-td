// The motion view (008 P5.3): a pure read of the `motion` table against the
// arena's frame clock. For each record it interpolates the position along
// the segment — never a row value, never stored (008 D5).
//
// The record's frame-clock window is [startMs, endMs]; before startMs the
// previous segment's tail (kept on the record) still plays, so a new target
// never pops; a record marked `hold` rests at its start point instead. The
// The duration is the service-measured span between the two samples, shortened
// by the slew token after a hold — the render stays at least one sample
// behind the newest row, with no mapping between the service's clock and the
// client's, and no extrapolation past the target.

import type { FrameMs } from "../db/clock";
import type { GameStore } from "../db/store";
import { readMotionRows } from "../db/store";
import type { MotionRow } from "../schema";

export interface Position {
	x: number;
	y: number;
}

const lerp = (from: Position, to: Position, t: number): Position => ({
	x: from.x + (to.x - from.x) * t,
	y: from.y + (to.y - from.y) * t,
});

const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));

/** The rendered position one motion record shows at `nowMs`. */
export function positionAt(row: MotionRow, nowMs: FrameMs): Position {
	const start: Position = { x: row.startX, y: row.startY };
	const target: Position = { x: row.targetX, y: row.targetY };
	if (nowMs < row.startMs) {
		// This segment has not started. A held arrival rests at its start
		// point; otherwise the previous segment's tail still plays.
		if (row.hold) return start;
		const tailSpan = row.startMs - row.prevStartMs;
		if (tailSpan <= 0) return start;
		const t = clamp01((nowMs - row.prevStartMs) / tailSpan);
		return lerp({ x: row.prevStartX, y: row.prevStartY }, start, t);
	}
	const span = row.endMs - row.startMs;
	if (span <= 0) return target;
	const t = clamp01((nowMs - row.startMs) / span);
	return lerp(start, target, t);
}

/** The frame's transient positions, keyed by entity key. Nothing here is
 *  stored; the next frame recomputes. */
export function advance(db: GameStore, nowMs: FrameMs): Map<string, Position> {
	const positions = new Map<string, Position>();
	for (const [key, row] of readMotionRows(db)) {
		positions.set(key, positionAt(row, nowMs));
	}
	return positions;
}

/** The rendered world-space motion an entity plays at `nowMs`: the
 *  playing segment's direction and speed (the tail counts — a new target
 *  never pops, and neither does its bearing); at rest the bearing aims at
 *  the core from the rendered position with zero speed (008 D8). The
 *  unnormalized delta is the answer for direction: the renderer
 *  normalizes and flips for screen; `speed` is world units per second,
 *  the closing band's movement gate. */
export interface Bearing {
	dx: number;
	dy: number;
	speed: number;
}

export function bearingAt(row: MotionRow, nowMs: FrameMs): Bearing {
	if (nowMs < row.startMs && !row.hold && row.startMs > row.prevStartMs) {
		const spanMs = row.startMs - row.prevStartMs;
		const dx = row.startX - row.prevStartX;
		const dy = row.startY - row.prevStartY;
		return {
			dx,
			dy,
			speed: spanMs > 0 ? (Math.hypot(dx, dy) / spanMs) * 1000 : 0,
		};
	}
	const dx = row.targetX - row.startX;
	const dy = row.targetY - row.startY;
	if (dx !== 0 || dy !== 0) {
		const spanMs = Math.max(1, row.endMs - row.startMs);
		return { dx, dy, speed: (Math.hypot(dx, dy) / spanMs) * 1000 };
	}
	const pos = positionAt(row, nowMs);
	return { dx: -pos.x, dy: -pos.y, speed: 0 };
}
