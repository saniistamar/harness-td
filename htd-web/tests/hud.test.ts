// The wave event grammar (006 D2): pure copy tests for the HUD's modifier
// banner — no DOM. The module's WaveModifier row is the input; the line is
// the announce-on-arrival copy in the event grammar's voice.

import { describe, expect, it } from "vitest";
import { modifierLine } from "../src/render/hud";

const mod = (
	event: string,
	rest: Partial<{
		spawnIntervalMult: number;
		hpMult: number;
		speedMult: number;
		elites: boolean;
	}> = {},
) => ({
	event: { tag: event },
	spawnIntervalMult: 1,
	hpMult: 1,
	speedMult: 1,
	elites: false,
	...rest,
});

describe("modifier line grammar", () => {
	it("surges announce the spawn pacing", () => {
		expect(modifierLine(mod("Surge", { spawnIntervalMult: 1.6 }))).toBe(
			"surge — spawns ×1.6 slower",
		);
	});

	it("armored and swarm name their own paths, in the module's order", () => {
		expect(modifierLine(mod("Armored", { hpMult: 1.4, speedMult: 0.75 }))).toBe(
			"armored — HP ×1.4 · speed ×0.75",
		);
		expect(modifierLine(mod("Swarm", { hpMult: 0.6, speedMult: 1.3 }))).toBe(
			"swarm — speed ×1.3 · HP ×0.6",
		);
	});

	it("reads the row's stacked multipliers, rounded for display", () => {
		// Jitter rides on top of the event multipliers: ×1.07 renders ×1.07.
		expect(modifierLine(mod("None", { hpMult: 1.07 }))).toBe(
			"steady — HP ×1.07",
		);
		expect(
			modifierLine(mod("None", { spawnIntervalMult: 0.85, speedMult: 1.15 })),
		).toBe("steady — spawns ×0.85 · speed ×1.15");
	});

	it("an untouched NONE/default roll announces nothing", () => {
		expect(modifierLine(mod("None"))).toBeNull();
	});

	it("elites append to whatever the wave rolled", () => {
		expect(
			modifierLine(mod("Surge", { spawnIntervalMult: 1.6, elites: true })),
		).toBe("surge — spawns ×1.6 slower · elites");
		expect(modifierLine(mod("None", { elites: true }))).toBe("steady — elites");
	});
});
