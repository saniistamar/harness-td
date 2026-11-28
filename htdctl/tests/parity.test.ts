import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { programDraw as webDraw } from "../../htd-web/src/game/projections/energy.ts";
import { programDraw as doorDraw } from "../src/energy.js";

const fixture = (name: string): string =>
	readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

describe("the door's projections match the web's", () => {
	test("the boot, mixed, and cycle programs draw the same", () => {
		for (const name of ["boot.json", "mixed.json", "cycle.json"]) {
			expect(doorDraw(fixture(name))).toBe(webDraw(fixture(name)));
		}
	});
});
