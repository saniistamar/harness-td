import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
	energyCapOf as webCap,
	programDraw as webDraw,
} from "../../htd-web/src/game/projections/energy.ts";
import {
	energyCapOf as doorCap,
	programDraw as doorDraw,
} from "../src/energy.js";

const fixture = (name: string): string =>
	readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

describe("the door's projections match the web's", () => {
	test("the boot, mixed, and cycle programs draw the same", () => {
		for (const name of ["boot.json", "mixed.json", "cycle.json"]) {
			expect(doorDraw(fixture(name))).toBe(webDraw(fixture(name)));
		}
	});

	test("the cap agrees over owned sets", () => {
		const sets: Array<Array<string>> = [
			[],
			["energy1"],
			["energy1", "energy2", "energy3"],
			["mod1", "energyTier", "energyTier"],
			["beam", "energy1", "bullet"],
		];
		for (const owned of sets) {
			expect(doorCap(owned)).toBe(webCap(owned));
		}
	});
});
