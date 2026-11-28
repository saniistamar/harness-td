import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
	renderBoard,
	renderCatalog,
	renderFeed,
	renderState,
} from "../src/render.js";
import {
	boardFixture,
	catalogFixture,
	feedFixture,
	singleCatalogFixture,
	stateFixture,
} from "./fixture.js";

const golden = (name: string): string =>
	readFileSync(new URL(`./golden/${name}`, import.meta.url), "utf8");

describe("the door's text contract", () => {
	test("state", () => {
		expect(`${renderState(stateFixture)}\n`).toBe(golden("state.txt"));
	});

	test("catalog and a single record", () => {
		expect(`${renderCatalog(catalogFixture)}\n`).toBe(golden("catalog.txt"));
		expect(`${renderCatalog(singleCatalogFixture)}\n`).toBe(
			golden("catalog-single.txt"),
		);
	});

	test("feed", () => {
		expect(
			`${renderFeed(feedFixture, "tick 2680 · 02:14 · 0.4s ago")}\n`,
		).toBe(golden("feed.txt"));
	});

	test("board", () => {
		expect(`${renderBoard(boardFixture)}\n`).toBe(golden("board.txt"));
	});

	test("the stamp is the last line of every read", () => {
		const state = renderState(stateFixture).split("\n");
		expect(state[state.length - 1]).toBe("tick 2680 · 02:14 · 0.4s ago");
		const feed = renderFeed(
			feedFixture,
			"tick 2680 · 02:14 · 0.4s ago",
		).split("\n");
		expect(feed[feed.length - 1]).toBe("tick 2680 · 02:14 · 0.4s ago");
	});
});
