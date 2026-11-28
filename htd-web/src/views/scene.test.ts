// The read-only screens' scene suite: the board and its records summary,
// the inspector, the full journal and the full tree. The screens are pure
// in the model; only the arena and the canvas mount.

import { Option } from "effect";
import { expect, given, Mount, scene, text } from "foldkit/scene";
import { describe, test, expect as vexpect } from "vitest";
import { ArenaMount } from "../arena/mounts";
import { InspectorCanvasMount } from "../canvas/mount";
import { init, update, view } from "../main";
import type { HudSummaryRow } from "../message";
import { Message } from "../message";
import { clockCells } from "./board";

const base = init().model;

const rosterEntry = (
	id: number,
	program: "live" | "staged" | "idle" = "live",
): HudSummaryRow["roster"][number] => ({
	id,
	x: 0,
	y: 0,
	targetMode: "nearest",
	restarting: false,
	program,
	refused: false,
	draw: 4,
	pendingDraw: 0,
	bytes: 120,
	frameTicks: 10,
	currentNode: "n2",
	frameWeapon: "beam",
	frameMode: "nearest",
});

const hud = (overrides: Partial<HudSummaryRow> = {}): HudSummaryRow => ({
	...base.hud,
	wave: 7,
	tick: 400,
	elapsedTicks: 320,
	runOrdinal: 1,
	budget: 60,
	slots: 2,
	slotReady: [0, 12],
	roster: [rosterEntry(1), rosterEntry(2, "staged")],
	counters: { integrity: 100, resource: 30, kills: 4, waveKills: 2 },
	highest: 9,
	energy: { live: 9, reserved: 4, cap: 24 },
	ownedTechs: ["energy1", "mod1", "beam", "bullet", "wave", "target"],
	...overrides,
});

const modelAt = (
	screen: "board" | "inspector" | "journal" | "tree",
): typeof base => ({
	...base,
	status: { _tag: "Connected", identity: "abc123def45678" },
	screen,
	selectedModule: Option.some(1),
	hud: hud(),
	journal: [
		{
			id: 1,
			tick: 380,
			kind: "load_accepted",
			text: "module 1 · boot.json · 9/24 staged",
		},
		{ id: 2, tick: 390, kind: "leak", text: "1 leaked · −5 integrity" },
		{
			id: 3,
			tick: 400,
			kind: "agent",
			text: "the front arc eats the beam; switching.",
		},
	],
	splits: [
		{ id: 1, run: 1, wave: 1, clearTick: 120, restarts: 0 },
		{ id: 2, run: 1, wave: 2, clearTick: 260, restarts: 0 },
	],
});

describe("the board clock", () => {
	test("keeps four cells under an hour and adds the hours field after it", () => {
		const under = { ...hud(), elapsedTicks: 72000 - 1 };
		vexpect(clockCells(under)).toEqual(["5", "9", "5", "9"]);
		vexpect(clockCells({ ...under, elapsedTicks: 72000 })).toEqual([
			"0",
			"1",
			"0",
			"0",
			"0",
			"0",
		]);
	});
});

describe("the board screen", () => {
	test("renders the global strip, the arena and a quiet run ladder", () => {
		scene(
			{ update, view },
			given(modelAt("board")),
			Mount.resolveAll([ArenaMount, Message.ClickedRing({ angle: 0 })]),
			expect(text("read only")).toExist(),
			expect(text("13/24")).toExist(),
			expect(text("2/5")).toExist(),
			expect(text("journal · latest ↗")).toExist(),
			expect(text("integrity")).toExist(),
			expect(text(/tree \d+\/\d+ · next/)).toExist(),
			expect(text("boot.json")).not.toExist(),
			expect(text("n2 → beam → nearest")).not.toExist(),
			expect(text("play — manual override")).not.toExist(),
		);
	});

	test("leaks stay in the module record, not the spectator journal", () => {
		const filtered = {
			...modelAt("board"),
			journal: [
				{ id: 1, tick: 380, kind: "leak", text: "1 leaked · −5 integrity" },
				{ id: 2, tick: 390, kind: "leak", text: "1 leaked · −5 integrity" },
				{
					id: 3,
					tick: 400,
					kind: "agent",
					text: "the front arc eats the beam; switching.",
				},
			],
		};
		scene(
			{ update, view },
			given(filtered),
			Mount.resolveAll([ArenaMount, Message.ClickedRing({ angle: 0 })]),
			expect(text("1 leaked · −5 integrity")).not.toExist(),
			expect(text(/leaks ×2/)).not.toExist(),
			expect(text("the front arc eats the beam; switching.")).toExist(),
		);
	});

	test("hover opens module detail while the panel stays quiet", () => {
		const previewing = {
			...modelAt("board"),
			previewModule: Option.some(2),
			journal: [
				...modelAt("board").journal,
				{
					id: 4,
					tick: 410,
					kind: "load_accepted",
					text: "module 2 · guard.json · 6/24 staged",
				},
			],
		};
		scene(
			{ update, view },
			given(previewing),
			Mount.resolveAll([ArenaMount, Message.ClickedRing({ angle: 0 })]),
			expect(text("module 02 · 4e")).toExist(),
			expect(text("guard.json")).toExist(),
		);
		scene(
			{ update, view },
			given({ ...previewing, previewModule: Option.none() }),
			Mount.resolveAll([ArenaMount, Message.ClickedRing({ angle: 0 })]),
			expect(text("guard.json")).not.toExist(),
		);
	});
});

describe("the inspector screen", () => {
	test("renders the roster, the pool, the canvas, the ledger and the branch", () => {
		scene(
			{ update, view },
			given(modelAt("inspector")),
			Mount.resolveAll([
				InspectorCanvasMount,
				Message.ClickedRing({ angle: 0 }),
			]),
			expect(text("modules")).toExist(),
			expect(text("energy · shared pool")).toExist(),
			expect(text("13 / 24 — live 9 · reserved 4")).toExist(),
			expect(text("ledger")).toExist(),
			expect(text("4e")).toExist(),
			expect(text("120 / 65,536")).toExist(),
			expect(text("live branch")).toExist(),
			expect(text("node · n2 · weapon · beam · target · nearest")).toExist(),
			expect(text("journal · latest")).toExist(),
		);
	});

	test("the empty module read has a named empty state", () => {
		const empty = {
			...modelAt("inspector"),
			selectedModule: Option.none(),
			hud: hud({ roster: [] }),
		};
		scene(
			{ update, view },
			given(empty),
			Mount.resolveAll([
				InspectorCanvasMount,
				Message.ClickedRing({ angle: 0 }),
			]),
			expect(text("no module selected")).toExist(),
			expect(text("no modules yet")).toExist(),
		);
	});
});

describe("the full reading screens", () => {
	test("the journal screen shows the lane and the splits", () => {
		scene(
			{ update, view },
			given(modelAt("journal")),
			expect(text("splits")).toExist(),
			expect(text("w1 · 00:02 · +0 restarts")).toExist(),
			expect(text("the front arc eats the beam; switching.")).toExist(),
		);
	});

	test("the tree screen shows the DAG and the selected-node detail", () => {
		scene(
			{ update, view },
			given(modelAt("tree")),
			expect(text("selected · available")).toExist(),
			expect(text("cap +4")).toExist(),
			expect(
				text(
					"the agent buys · the browser reads · a refused purchase debits nothing",
				),
			).toExist(),
		);
	});
});
