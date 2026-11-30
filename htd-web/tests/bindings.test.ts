// The regenerated bindings are the client's only schema surface (W6):
// these pins hold the generated tree to the row shapes this client reads —
// the wave/world/enemy rows carry their columns, the system procedures are
// present, and the private tables (rng_secrets, system_auth) appear NOWHERE
// (the sim-side freeze test mirrors this scan).

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const BINDINGS = join(import.meta.dirname, "../src/module_bindings");

const read = (...parts: string[]): string =>
	readFileSync(join(BINDINGS, ...parts), "utf8");

describe("sim bindings surface", () => {
	it("the regenerated procedure surface is present", () => {
		// The system capability: claim/rotate/phase/set-code. The client never
		// calls them; the codegen proves the surface.
		for (const file of [
			"claim_system_procedure.ts",
			"rotate_seed_procedure.ts",
			"world_phase_procedure.ts",
			"set_join_code_procedure.ts",
		]) {
			expect(existsSync(join(BINDINGS, file)), file).toBe(true);
		}
	});

	it("the rows the HUD and store read carry the 006 columns", () => {
		const types = read("types.ts");
		// wave_states.modifier + elites_spawned — the banner's input.
		expect(types).toMatch(
			/export const WaveModifier = __t\.object\("WaveModifier"/,
		);
		expect(types).toMatch(/elitesSpawned: __t\.u32\(\)/);
		// enemies.elite — the per-spawn elite flag the pricing reads.
		expect(types).toMatch(/elite: __t\.bool\(\)/);
		// The event grammar rides the row as the tagged enum.
		expect(types).toMatch(
			/None: __t\.unit\(\),\s*\n\s*Surge: __t\.unit\(\),\s*\n\s*Armored: __t\.unit\(\),\s*\n\s*Swarm: __t\.unit\(\),/,
		);
	});

	it("no private table reaches any binding file (the freeze, mirrored)", () => {
		const needles = [
			"rng_secrets",
			"RngSecret",
			"system_auth",
			"SystemAuth",
			"wave_plans",
			"WavePlan",
		];
		const offenders: string[] = [];
		for (const name of readdirSync(BINDINGS)) {
			if (!name.endsWith(".ts")) continue;
			const text = readFileSync(join(BINDINGS, name), "utf8");
			for (const needle of needles) {
				if (text.includes(needle)) offenders.push(`${name} mentions ${needle}`);
			}
		}
		expect(offenders).toEqual([]);
	});
});
