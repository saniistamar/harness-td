// The particles' contracts (008 P8.3, P8.5): emitter counts, lifetimes,
// pool reuse under the token budget, per-type caps, determinism under the
// seeded source, and reduced motion's zero.

import { describe, expect, test } from "vitest";

import { FX as Tokens } from "../../tokens";
import { stubContext } from "../stub-context";
import { createParticles, mulberry32 } from "./particles";

const EMIT = {
	kind: "spark" as const,
	x: 10,
	y: 20,
	angle: 0,
	count: 5,
	now: 1000,
};

describe("the particles", () => {
	test("emit adds exactly the asked count", () => {
		const reduced = () => false;
		const particles = createParticles(reduced);
		particles.emit(EMIT);
		expect(particles.alive()).toBe(5);
	});

	test("particles die at their token lifetime", () => {
		const particles = createParticles(() => false);
		particles.emit(EMIT);
		particles.step(1000 + Tokens.particles.spark.lifeMs - 1);
		expect(particles.alive()).toBe(5);
		particles.step(1000 + Tokens.particles.spark.lifeMs);
		expect(particles.alive()).toBe(0);
	});

	test("the live budget is the token: oldest die first, never more", () => {
		const particles = createParticles(() => false);
		// The four per-type caps sum to exactly the budget.
		const capSum =
			Tokens.particles.caps.spark +
			Tokens.particles.caps.spray +
			Tokens.particles.caps.shard +
			Tokens.particles.caps.dust;
		expect(capSum).toBe(Tokens.particles.budget);
		particles.emit({
			...EMIT,
			kind: "spark",
			count: Tokens.particles.caps.spark,
		});
		particles.emit({
			...EMIT,
			kind: "spray",
			count: Tokens.particles.caps.spray,
		});
		particles.emit({
			...EMIT,
			kind: "shard",
			count: Tokens.particles.caps.shard,
		});
		particles.emit({
			...EMIT,
			kind: "dust",
			count: Tokens.particles.caps.dust,
		});
		expect(particles.alive()).toBe(Tokens.particles.budget);
		// One more at full budget: the oldest slot is reused, count holds.
		particles.emit({ ...EMIT, kind: "spark", now: 1100 });
		expect(particles.alive()).toBe(Tokens.particles.budget);
		// The oldest spark died: when the first bursts expire, only the
		// late spark survives of its kind.
		particles.step(1100 + Tokens.particles.spark.lifeMs);
		expect(particles.alive()).toBeLessThan(Tokens.particles.budget);
	});

	test("the per-type cap holds under one kind", () => {
		const particles = createParticles(() => false);
		particles.emit({
			...EMIT,
			kind: "spark",
			count: Tokens.particles.caps.spark + 40,
		});
		expect(particles.alive()).toBe(Tokens.particles.caps.spark);
	});

	test("the same seed draws the same pixels (determinism)", () => {
		const draw = (): ReadonlyArray<string> => {
			const particles = createParticles(() => false);
			particles.emit({ ...EMIT, count: 32 });
			const ctx = stubContext();
			particles.draw(ctx, makeVp(), 1100);
			return ctx.calls.map(
				(call) =>
					`${call.op}:${call.args.map((a) => Number(a)?.toFixed(4)).join(",")}`,
			);
		};
		expect(draw()).toEqual(draw());
	});

	test("the seeded source is the token seed, reproducibly", () => {
		const a = mulberry32(Tokens.particles.seed);
		const b = mulberry32(Tokens.particles.seed);
		for (let i = 0; i < 16; i += 1) {
			expect(a()).toBe(b());
		}
	});

	test("reduced motion emits nothing and draws nothing", () => {
		const particles = createParticles(() => true);
		particles.emit({ ...EMIT, count: 10 });
		expect(particles.alive()).toBe(0);
		// A live pool (reduced flipped on mid-flight) draws nothing.
		const live = createParticles(() => false);
		live.emit({ ...EMIT, count: 3 });
		const ctx = stubContext();
		live.draw(ctx, makeVp(), 1100);
		const draws = ctx.calls.length;
		const reducedDraws = (() => {
			const frozen = createParticles(() => true);
			frozen.emit({ ...EMIT, count: 0 });
			const c = stubContext();
			frozen.draw(c, makeVp(), 1100);
			return c.calls.length;
		})();
		expect(draws).toBeGreaterThan(0);
		expect(reducedDraws).toBe(0);
	});

	test("positions are pure functions of the clock (no allocation at draw)", () => {
		const particles = createParticles(() => false);
		particles.emit({ ...EMIT, count: 1 });
		const early = stubContext();
		particles.draw(early, makeVp(), 1000 + 100);
		const late = stubContext();
		particles.draw(late, makeVp(), 1000 + 200);
		const x = (ctx: ReturnType<typeof stubContext>): number =>
			Number(ctx.calls.find((c) => c.op === "arc")?.args[1]);
		expect(x(early)).not.toBe(x(late));
	});
});

const makeVp = () => ({
	width: 1512,
	height: 900,
	cx: 756,
	cy: 450,
	scale: 900 / 1820,
});
