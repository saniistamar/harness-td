import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const distro = new URL("../../pie/", import.meta.url).pathname;

describe("the distro", () => {
	test("carries the seat's five files and no secrets", () => {
		for (const file of [
			"APPEND_SYSTEM.md",
			"settings.json",
			"launch",
			"VERSION",
			"skills/htdctl/SKILL.md",
			"skills/program/SKILL.md",
		]) {
			expect(existsSync(join(distro, file))).toBe(true);
		}
		expect(existsSync(join(distro, "auth.json"))).toBe(false);
		expect(existsSync(join(distro, "models.json"))).toBe(false);
	});

	test("every skill has frontmatter with a name and a routing description", () => {
		for (const name of readdirSync(join(distro, "skills"))) {
			const text = readFileSync(
				join(distro, "skills", name, "SKILL.md"),
				"utf8",
			);
			const match = /^---\nname: (\S+)\ndescription: (.+)\n---\n/.exec(text);
			expect(match, `${name} has frontmatter`).not.toBeNull();
			expect(match?.[1]).toBe(name);
			expect((match?.[2] ?? "").length).toBeGreaterThan(40);
		}
	});

	test("the system append is one paragraph and does not replace pi's prompt", () => {
		const text = readFileSync(join(distro, "APPEND_SYSTEM.md"), "utf8");
		expect(text.trim().split("\n\n")).toHaveLength(1);
		expect(text.length).toBeLessThan(1200);
		expect(text).toContain("htdctl");
		expect(text).toContain("spectates you through the Feed");
	});
});
