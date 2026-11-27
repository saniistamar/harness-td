// The regenerated bindings are the client's only schema surface (W6/006):
// these pins hold the generated tree to the row shapes this client reads —
// the public answer table exists, the wave/world/enemy rows carry the 006
// columns, and the private tables (rng_secrets, decide_requests, system_auth)
// appear NOWHERE (the module-side freeze test mirrors this scan).

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const BINDINGS = join(import.meta.dirname, "../src/module_bindings");

const read = (...parts: string[]): string =>
	readFileSync(join(BINDINGS, ...parts), "utf8");

describe("module bindings surface", () => {
	it("the public decide answer table exists and is wired into the index", () => {
		// 006 P4c: decide_answers is the public answer surface — the row the
		// HUD-adjacent surfaces could read; its presence here is the sanity
		// pin (decide_requests must never appear beside it).
		expect(existsSync(join(BINDINGS, "decide_answers_table.ts"))).toBe(true);
		const index = read("index.ts");
		expect(index).toContain("decide_answers_table");
		expect(index).toContain('"decide_answers"');
	});

	it("the regenerated procedure surface is present", () => {
		// The system-role queue: claim/pending/submit/rotate are the runner's
		// contract (the client never calls them; the codegen proves the surface).
		for (const file of [
			"claim_system_procedure.ts",
			"pending_jobs_procedure.ts",
			"rotate_seed_procedure.ts",
			"submit_answer_reducer.ts",
		]) {
			expect(existsSync(join(BINDINGS, file)), file).toBe(true);
		}
	});

	it("the rows the HUD and store read carry the 006 columns", () => {
		const types = read("types.ts");
		// worlds.oracle_degraded — the degraded chip's ONLY input.
		expect(types).toMatch(/oracleDegraded: __t\.bool\(\)/);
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
			"decide_requests",
			"DecideRequest",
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
