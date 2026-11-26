import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { clearProgram, EXAMPLES } from "./programs";
import { validate } from "./validate";

/** Extract the r#"..."# program constants from the module source so the
 * editor's example ports are pinned byte-equal (after JSON parse) to what
 * the server ships.
 *
 * Read is cwd-anchored: the vitest split moves this suite into the `app`
 * happy-dom project, where import.meta.url is an http URL — unusable for
 * node:fs. Every gate and script runs with cwd = htd-web (the same anchor
 * uno.config's preflight cites), so the relative path resolves to the real
 * file on disk. */
function serverProgram(name: string): unknown {
	const src = readFileSync("../htd-spacetime/src/programs.rs", "utf8");
	const m = new RegExp(
		`pub const ${name.toUpperCase()}: &str = r#"(.*?)"#;`,
		"s",
	).exec(src);
	if (!m) throw new Error(`programs.rs has no ${name}`);
	return JSON.parse(m[1]!);
}

describe("example program ports", () => {
	for (const [name, rustName] of Object.entries({
		spinner: "spinner",
		sweeper: "sweeper",
		sentry: "sentry",
		hunter: "hunter",
		mixed: "mixed",
		relocate: "relocate",
		guard: "guard",
	})) {
		it(`port of ${rustName} matches the server source`, () => {
			expect(EXAMPLES[name]).toEqual(serverProgram(rustName));
		});
	}

	it("every example passes the light validator", () => {
		for (const [name, prog] of Object.entries(EXAMPLES)) {
			const issues = validate(prog, JSON.stringify(prog));
			expect(issues, name).toEqual([]);
		}
	});

	it("the clear program is a valid start-only program", () => {
		const clear = clearProgram();
		expect(validate(clear, JSON.stringify(clear))).toEqual([]);
		expect(clear.nodes).toHaveLength(1);
		expect(clear.nodes[0]!.type).toBe("flow.start");
		expect(clear.edges).toHaveLength(0);
	});
});
