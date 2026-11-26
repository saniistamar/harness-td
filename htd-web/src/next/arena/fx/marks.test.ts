// The marks' contracts (008 P8.1, P8.5): the kill mark's lifetime, spawn
// pulses, the hot-swap beat's heat (reduced motion's one static bright
// frame), the leak beat's dim and pulse, and the rate-limited vignette
// kick — a burst of leaks reads as one alarm.

import { describe, expect, test } from "vitest";

import { FX as Tokens } from "../../tokens";
import { createMarks } from "./marks";

describe("the marks", () => {
	test("kill marks live one burst token", () => {
		const marks = createMarks();
		marks.ingest({
			now: 1000,
			kills: [{ x: 100, y: 0, neutral: false }],
			spawns: [],
			swaps: [],
			leak: false,
		});
		expect(marks.bursts()).toHaveLength(1);
		marks.step(1000 + Tokens.burst.ms - 1);
		expect(marks.bursts()).toHaveLength(1);
		marks.step(1000 + Tokens.burst.ms);
		expect(marks.bursts()).toHaveLength(0);
	});

	test("spawn pulses live one pulse token", () => {
		const marks = createMarks();
		marks.ingest({
			now: 500,
			kills: [],
			spawns: [{ x: -700, y: 100 }],
			swaps: [],
			leak: false,
		});
		expect(marks.pulses()).toHaveLength(1);
		marks.step(500 + Tokens.spawnPulse.ms);
		expect(marks.pulses()).toHaveLength(0);
	});

	test("the hot-swap beat collapses over the token and ends", () => {
		const marks = createMarks();
		marks.ingest({
			now: 2000,
			kills: [],
			spawns: [],
			swaps: [{ key: "modules:3" }],
			leak: false,
		});
		expect(marks.swapHeat("modules:3", 2000, false)).toBe(1);
		const mid = marks.swapHeat(
			"modules:3",
			2000 + Tokens.swap.collapseMs / 2,
			false,
		);
		expect(mid).toBeGreaterThan(0);
		expect(mid).toBeLessThan(1);
		expect(marks.swapping("modules:3", 2000 + Tokens.swap.collapseMs - 1)).toBe(
			true,
		);
		expect(marks.swapping("modules:3", 2000 + Tokens.swap.collapseMs)).toBe(
			false,
		);
		expect(
			marks.swapHeat("modules:3", 2000 + Tokens.swap.collapseMs, false),
		).toBe(0);
	});

	test("reduced motion gives one static bright frame, then the outline", () => {
		const marks = createMarks();
		marks.ingest({
			now: 2000,
			kills: [],
			spawns: [],
			swaps: [{ key: "modules:1" }],
			leak: false,
		});
		expect(marks.swapHeat("modules:1", 2001, true)).toBe(1);
		expect(
			marks.swapHeat("modules:1", 2000 + Tokens.resume.clampMs + 1, true),
		).toBe(0);
	});

	test("the leak beat dims and pulses the tower for its tokens", () => {
		const marks = createMarks();
		marks.ingest({ now: 1000, kills: [], spawns: [], swaps: [], leak: true });
		const beat = marks.leak(1100);
		expect(beat).not.toBeNull();
		expect(marks.leak(1000 + Tokens.leak.dimMs)).toBeNull();
	});

	test("the vignette kick is rate-limited: a burst of leaks reads as one alarm", () => {
		const marks = createMarks();
		marks.ingest({ now: 0, kills: [], spawns: [], swaps: [], leak: true });
		expect(marks.kickAlpha(50)).toBeGreaterThan(0);
		// A second leak inside the window does not re-kick: the first kick's
		// window already closed.
		marks.ingest({ now: 400, kills: [], spawns: [], swaps: [], leak: true });
		expect(marks.kickAlpha(400)).toBe(0);
		// Past the window, the next leak kicks again.
		marks.ingest({
			now: 1000 + Tokens.vignette.kickEveryMs,
			kills: [],
			spawns: [],
			swaps: [],
			leak: true,
		});
		expect(
			marks.kickAlpha(1000 + Tokens.vignette.kickEveryMs + 50),
		).toBeGreaterThan(0);
	});
});
