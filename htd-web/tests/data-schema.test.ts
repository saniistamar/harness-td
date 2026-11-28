import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020";
import { describe, expect, it } from "vitest";

// The web-side schema gate (019 P1.6, D7): every data/game file validates
// against its hand-written data/schema document (draft 2020-12). The
// schema is the shape authority; this test fails on any data↔schema
// disagreement. The Rust twin lives at htd-spacetime/tests/schema.rs.
// Reads are cwd-anchored: every gate and script runs with cwd = htd-web
// (see editor/registry.test.ts's presence test).

const GAME_FILES = [
	"manifest",
	"enemies",
	"squads",
	"weapons",
	"tech-tree",
	"waves",
	"economy",
	"nodes",
	"scorecard",
	"bosses",
] as const;

const read = (path: string): string => readFileSync(path, "utf8");

describe("the data home validates against data/schema", () => {
	const defs = JSON.parse(read("../data/schema/_defs.schema.json"));

	// ajv resolves the per-file schemas' absolute $ref against the defs'
	// $id — the schemas register locally, nothing fetches.
	const ajv = new Ajv2020({ allErrors: true });
	ajv.addSchema(defs);

	it("carries one schema per game file", () => {
		for (const name of GAME_FILES) {
			const raw = read(`../data/schema/${name}.schema.json`);
			const schema = JSON.parse(raw);
			expect(schema.$schema, `${name}.schema.json dialect`).toBe(
				"https://json-schema.org/draft/2020-12/schema",
			);
			expect(schema.$id, `${name}.schema.json $id`).toBe(
				`https://harness-td.hikayatlabs.dev/schema/${name}.schema.json`,
			);
		}
	});

	for (const name of GAME_FILES) {
		it(`data/game/${name}.json validates`, () => {
			const schema = JSON.parse(read(`../data/schema/${name}.schema.json`));
			const instance = JSON.parse(read(`../data/game/${name}.json`));
			const validate = ajv.compile(schema);
			const ok = validate(instance);
			expect(ok, `${name}: ${ajv.errorsText(validate.errors)}`).toBe(true);
		});
	}

	it("the schema bites on an unknown field", () => {
		// A fresh compiler: the shared instance already holds enemies.schema.json.
		const ajv2 = new Ajv2020({ allErrors: true });
		ajv2.addSchema(JSON.parse(read("../data/schema/_defs.schema.json")));
		const schema = JSON.parse(read("../data/schema/enemies.schema.json"));
		const instance = JSON.parse(read("../data/game/enemies.json"));
		const validate = ajv2.compile(schema);
		expect(validate(instance)).toBe(true);
		const bad = structuredClone(instance);
		bad[0].typo = "extra";
		expect(validate(bad)).toBe(false);
	});
});
