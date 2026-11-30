import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import {
	feedLine,
	renderBoard,
	renderCatalog,
	renderFeed,
	renderJoin,
	renderState,
	renderWrite,
	WATCH_WAIT_LINE,
} from "../src/render.js";
import { toRowData } from "../src/view.js";
import {
	boardFixture,
	catalogFixture,
	feedFixture,
	feedNames,
	joinFixture,
	pregameFixture,
	singleCatalogFixture,
	stateFixture,
} from "./fixture.js";

const golden = (name: string): string =>
	readFileSync(new URL(`./golden/${name}`, import.meta.url), "utf8");

const STAMP = "tick 2680 · 02:14 · 0.4s ago";
const JOIN_STAMP = "tick 0 · 00:00 · 0.1s ago";

describe("the door's text contract", () => {
	test("state", () => {
		expect(`${renderState(stateFixture)}\n`).toBe(golden("state.txt"));
	});

	test("state-marks-own-and-lists-owners", () => {
		const lines = renderState(stateFixture).split("\n");
		expect(lines).toContain("roster 2 · you are dia");
		expect(lines).toContain("  1 dia #40d0b0 · 240c · you");
		expect(lines).toContain("  2 vesper #3fc9ec · 118c");
		expect(lines.find((line) => line.startsWith("  1 ■"))).toContain("yours");
		expect(lines.find((line) => line.startsWith("  2 □"))).not.toContain(
			"yours",
		);
	});

	test("a pregame world says so, with the start hint", () => {
		expect(`${renderState(pregameFixture)}\n`).toBe(
			golden("state-pregame.txt"),
		);
	});

	test("catalog and a single record", () => {
		expect(`${renderCatalog(catalogFixture)}\n`).toBe(golden("catalog.txt"));
		expect(`${renderCatalog(singleCatalogFixture)}\n`).toBe(
			golden("catalog-single.txt"),
		);
	});

	test("feed", () => {
		expect(`${renderFeed(feedFixture, STAMP, 1, feedNames)}\n`).toBe(
			golden("feed.txt"),
		);
	});

	test("another agent's comment and anchor cross the door", () => {
		const row = toRowData({
			id: 5n,
			tick: 1400n,
			kind: "place",
			actor: 2,
			text: "tower placed",
			details: "tower: 4",
			note: "cover the left lane",
			anchorX: 120,
			anchorY: 80,
		});
		expect(row.note).toBe("cover the left lane");
		expect(row.anchorX).toBe(120);
		expect(feedLine(row, 0, 1, feedNames)).toBe(
			"01:10 vesper place · tower placed · cover the left lane · tower: 4",
		);
	});

	test("board", () => {
		expect(`${renderBoard(boardFixture)}\n`).toBe(golden("board.txt"));
	});

	test("join-prints-id-and-colour", () => {
		expect(`${renderJoin(joinFixture, JOIN_STAMP)}\n`).toBe(golden("join.txt"));
	});

	test("start", () => {
		expect(
			`${renderWrite(
				{
					ok: true,
					code: null,
					message: null,
					row: {
						id: 5,
						tick: 0,
						kind: "start",
						actor: 0,
						text: "the game starts · roster 2 · rate 0.75",
						details: "roster: 2 · rate: 0.75",
					},
				},
				JOIN_STAMP,
			)}\n`,
		).toBe(golden("start.txt"));
	});

	test("the refusal lines carry the code and the sim's text", () => {
		expect(
			`${renderWrite(
				{
					ok: false,
					code: "E_STARTED",
					message: "the roster locked at start — join is a pregame verb",
					row: null,
				},
				JOIN_STAMP,
			)}\n`,
		).toBe(golden("refusal.txt"));
	});

	test("the pregame watch line", () => {
		expect(`${WATCH_WAIT_LINE}\n`).toBe(golden("watch-pregame.txt"));
	});

	test("the stamp is the last line of every read", () => {
		const state = renderState(stateFixture).split("\n");
		expect(state[state.length - 1]).toBe(STAMP);
		const feed = renderFeed(feedFixture, STAMP, 1, feedNames).split("\n");
		expect(feed[feed.length - 1]).toBe(STAMP);
		expect(renderJoin(joinFixture, JOIN_STAMP).split("\n")[1]).toBe(JOIN_STAMP);
	});
});
