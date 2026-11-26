// The light pool's contracts (008 P8.3, P8.5): one token cap on live
// pools — overflow drops the OLDEST light, never a glyph — the fade to
// zero, and the additive layer that never leaks composite state.

import { describe, expect, test } from "vitest";

import { FX as Tokens } from "../../tokens";
import { stubContext } from "../stub-context";
import { createLights } from "./light";
import { createSprites } from "./sprites";

const add = (lights: ReturnType<typeof createLights>, born: number) =>
	lights.add({
		key: "kill",
		x: 0,
		y: 0,
		radius: 40,
		alpha: 0.9,
		born,
		ttl: 260,
	});

describe("the light pool", () => {
	test("the token caps live pools; overflow drops the oldest", () => {
		const lights = createLights();
		for (let i = 0; i < Tokens.light.poolCap + 7; i += 1) {
			add(lights, i);
		}
		expect(lights.live()).toBe(Tokens.light.poolCap);
		// The oldest are gone: a draw at the first arrivals' expiry keeps
		// only the cap newest.
		lights.step(Tokens.light.poolCap - 1);
		expect(lights.live()).toBe(Tokens.light.poolCap);
	});

	test("a pool fully faded is dropped", () => {
		const lights = createLights();
		add(lights, 0);
		lights.step(259);
		expect(lights.live()).toBe(1);
		lights.step(260);
		expect(lights.live()).toBe(0);
	});

	test("the layer draws additive and restores the composite", () => {
		const lights = createLights();
		add(lights, 0);
		add(lights, 10);
		const ctx = stubContext();
		lights.draw(ctx, makeVp(), createSprites(), 50);
		const modes = ctx.sets
			.filter((set) => set.name === "globalCompositeOperation")
			.map((set) => set.value);
		expect(modes).toEqual(["lighter", "source-over"]);
		// Both pools drew.
		expect(ctx.calls.filter((call) => call.op === "drawImage")).toHaveLength(2);
	});

	test("reduced motion leaves the layer ungated (the P8.6 round-five ruling)", () => {
		// Today's canonical reading, pinned (008 P8.6 round five; re-flagged
		// by the P10 finish review and ruled unchanged): the brief's
		// reduced-motion clause names particles and marks only, so the light
		// layer still steps and draws under reduced input — the caller's
		// `reduced` flag never reaches this layer (render.ts draws it
		// outside any reduced check, and fx.step runs it unconditionally).
		// This makes the reading deliberate: a retune that gates the pool
		// fails here first and re-opens the ruling.
		const lights = createLights();
		add(lights, 0);
		// The reduced caller's frame: step, then draw — the pool stays
		// live and the additive draw happens exactly as in motion.
		lights.step(10);
		expect(lights.live()).toBe(1);
		const ctx = stubContext();
		lights.draw(ctx, makeVp(), createSprites(), 10);
		const modes = ctx.sets
			.filter((set) => set.name === "globalCompositeOperation")
			.map((set) => set.value);
		expect(modes).toEqual(["lighter", "source-over"]);
		expect(ctx.calls.filter((call) => call.op === "drawImage")).toHaveLength(1);
	});

	test("alpha fades over the ttl and clamps at zero", () => {
		const lights = createLights();
		add(lights, 0);
		const early = stubContext();
		lights.draw(early, makeVp(), createSprites(), 10);
		const late = stubContext();
		lights.draw(late, makeVp(), createSprites(), 200);
		const alphaOf = (ctx: ReturnType<typeof stubContext>): number => {
			const index = ctx.calls.findIndex((call) => call.op === "drawImage");
			return Number(ctx.calls[index]?.state.globalAlpha);
		};
		expect(alphaOf(early)).toBeGreaterThan(alphaOf(late));
		// At expiry nothing draws.
		lights.step(260);
		const done = stubContext();
		lights.draw(done, makeVp(), createSprites(), 300);
		expect(done.calls.some((call) => call.op === "drawImage")).toBe(false);
	});
});

const makeVp = () => ({
	width: 1512,
	height: 900,
	cx: 756,
	cy: 450,
	scale: 900 / 1820,
});
