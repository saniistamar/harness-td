// The viewport's contracts (008 P8.2): the locked camera — the tower is
// always the element's center, world y grows up while screen y grows
// down, the scale fits the rim plus its margin, and the click path
// round-trips through the same math.

import { describe, expect, test } from "vitest";

import { ARENA } from "../tokens";
import { len, makeViewport, toScreenX, toScreenY, toWorld } from "./viewport";

describe("the viewport", () => {
	test("the tower is the element's center, always", () => {
		const vp = makeViewport(1512, 900);
		expect(toScreenX(vp, 0)).toBe(756);
		expect(toScreenY(vp, 0)).toBe(450);
		const narrow = makeViewport(390, 844);
		expect(toScreenX(narrow, 0)).toBe(195);
		expect(toScreenY(narrow, 0)).toBe(422);
	});

	test("the scale fits the rim plus the margin inside the element", () => {
		const vp = makeViewport(1512, 900);
		expect(vp.scale).toBeCloseTo(900 / (2 * (ARENA.radius + ARENA.margin)), 10);
		// The rim fits, with margin to spare.
		expect(len(vp, ARENA.radius)).toBeLessThan(450);
		expect(len(vp, ARENA.radius + ARENA.margin)).toBeCloseTo(450, 6);
	});

	test("world y grows up; screen y grows down", () => {
		const vp = makeViewport(1512, 900);
		expect(toScreenY(vp, 100)).toBeLessThan(toScreenY(vp, 0));
		expect(toScreenY(vp, 0) - toScreenY(vp, 100)).toBeCloseTo(len(vp, 100), 10);
	});

	test("the click path round-trips through the tower-centered math", () => {
		const vp = makeViewport(1512, 900);
		const world = { x: 300, y: -180 };
		const sx = toScreenX(vp, world.x);
		const sy = toScreenY(vp, world.y);
		const back = toWorld(vp, sx, sy);
		expect(back.x).toBeCloseTo(world.x, 10);
		expect(back.y).toBeCloseTo(world.y, 10);
	});

	test("a ring click's angle reads the same in world space as on screen", () => {
		// The geometry never moves (never-move 1): the angle at the click is
		// the angle the place ring carries.
		const vp = makeViewport(1512, 900);
		const angle = Math.PI / 3;
		const radius = ARENA.placeRing;
		const world = { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
		const click = toWorld(vp, toScreenX(vp, world.x), toScreenY(vp, world.y));
		expect(Math.atan2(click.y, click.x)).toBeCloseTo(angle, 10);
	});
});
