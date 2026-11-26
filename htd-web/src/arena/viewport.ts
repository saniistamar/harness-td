// The arena's viewport (008 P8.2): the locked camera. World (0, 0) is the
// tower, always the viewport's center; screen y flips (world y grows up);
// the scale fits the spawn rim plus its margin inside the element. No
// shake, no zoom, ever (008 P8.1: never-move 3) — the geometry tokens are
// the whole truth here.

import { ARENA } from "../tokens";

export interface Viewport {
	readonly width: number;
	readonly height: number;
	readonly cx: number;
	readonly cy: number;
	readonly scale: number;
}

/** The viewport for an element of `width` × `height` CSS pixels. */
export const makeViewport = (width: number, height: number): Viewport => {
	const scale = Math.min(width, height) / (2 * (ARENA.radius + ARENA.margin));
	return {
		width,
		height,
		cx: width / 2,
		cy: height / 2,
		scale,
	};
};

/** World units → screen pixels. */
export const len = (vp: Viewport, world: number): number => world * vp.scale;

/** World x → screen x. */
export const toScreenX = (vp: Viewport, x: number): number =>
	vp.cx + x * vp.scale;

/** World y → screen y (flipped). */
export const toScreenY = (vp: Viewport, y: number): number =>
	vp.cy - y * vp.scale;

/** Screen CSS-pixel point → world point (the click → ring angle path). */
export const toWorld = (
	vp: Viewport,
	sx: number,
	sy: number,
): { x: number; y: number } => ({
	x: (sx - vp.cx) / vp.scale,
	y: -(sy - vp.cy) / vp.scale,
});
