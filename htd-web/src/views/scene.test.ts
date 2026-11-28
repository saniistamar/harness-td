// The screens' scene suite (027 D12): the navbar's connection truth, the
// Game screen — the feed rail, the wave line, the right column, the
// selection's viewer and inspector — and the Pregame overlay. The screens
// are pure in the model; the arena and the canvas are mounts.

import { Option } from "effect";
import { expect, given, Mount, scene, text } from "foldkit/scene";
import { describe, test } from "vitest";
import { ArenaMount } from "../arena/mounts";
import { InspectorCanvasMount } from "../canvas/mount";
import { clockText } from "./game";
import { init, update, view } from "../main";
import type { HudSummaryRow } from "../message";
import { Message } from "./../message";

const base = init().model;

const rosterEntry = (
	id: number,
	program: "live" | "staged" | "idle" = "live",
): HudSummaryRow["roster"][number] => ({
	id,
	x: 0,
	y: 0,
	owner: 1,
	restarting: false,
	program,
	kills: 3,
	damage: 240,
});

const playerRow = (
	id: number,
	name: string,
	colour = "#40d0b0",
): HudSummaryRow["players"][number] => ({
	id,
	name,
	colour,
	credits: 42,
	energyCap: 30,
	energyUsed: 9,
	towerCap: 6,
	energyTier: 1,
	towerTier: 0,
});

const hud = (overrides: Partial<HudSummaryRow> = {}): HudSummaryRow => ({
	...base.hud,
	wave: 7,
	tick: 400,
	phase: "Running",
	elapsedTicks: 320,
	roster: [rosterEntry(1), rosterEntry(2, "staged")],
	players: [playerRow(1, "ada"), playerRow(2, "bo", "#3fc9ec")],
	counters: { health: 100, kills: 4, deaths: 2, waveKills: 2 },
	restarts: 1,
	...overrides,
});

const modelAt = (overrides: Partial<typeof base> = {}): typeof base => ({
	...base,
	status: { _tag: "Connected", identity: "abc123def45678" },
	hud: hud(),
	feed: [
		{
			id: 1,
			tick: 380,
			kind: "load_accepted",
			actor: 1,
			text: "tower 1 · boot.json live",
			details: "tower: 1 · module: boot",
		},
		{
			id: 2,
			tick: 390,
			kind: "agent",
			actor: 2,
			text: "the front arc eats the beam; switching.",
			details: "",
		},
		{
			id: 3,
			tick: 400,
			kind: "wave_clear",
			actor: 0,
			text: "wave 7 cleared · tick 400",
			details: "wave: 7 · split: 16.0",
		},
		{
			id: 4,
			tick: 400,
			kind: "leak",
			actor: 0,
			text: "1 leaked · −5 health",
			details: "count: 1 · damage: 5 · health: 95",
		},
	],
	...overrides,
});

// The arena's resolution is neutral: the arena is on every Game render;
// ProcessDied changes no selection.
const ARENA_NEUTRAL = [ArenaMount, Message.ProcessDied({ name: "arena" })] as const;
const CANVAS = [InspectorCanvasMount, Message.ProcessDied({ name: "canvas" })] as const;
const MOUNTS = [ARENA_NEUTRAL] as const;

describe("connection-truth-in-navbar", () => {
	test("the navbar names online with its dot", () => {
		scene(
			{ update, view },
			given(modelAt()),
			Mount.resolveAll(...MOUNTS),
			expect(text("harness-td")).toExist(),
			expect(text("online")).toExist(),
			expect(text("game")).toExist(),
			expect(text("modules")).toExist(),
			expect(text("upgrades")).toExist(),
		);
	});

	test("connecting and offline name themselves", () => {
		const connecting = { ...modelAt(), status: { _tag: "Connecting" } as const };
		scene(
			{ update, view },
			given(connecting),
			Mount.resolveAll(ARENA_NEUTRAL),
			expect(text("connecting")).toExist(),
			expect(text("online")).not.toExist(),
		);
		const offline = {
			...modelAt(),
			hud: hud({ stale: true }),
		};
		scene(
			{ update, view },
			given(offline),
			Mount.resolveAll(...MOUNTS),
			expect(text("offline")).toExist(),
		);
	});
});

describe("feed-rail-renders-actor-and-details", () => {
	test("a player row carries the author, the text and the structured details", () => {
		scene(
			{ update, view },
			given(modelAt()),
			Mount.resolveAll(...MOUNTS),
			expect(text("ada")).toExist(),
			expect(text("tower 1 · boot.json live")).toExist(),
			expect(text("tower: 1 · module: boot")).toExist(),
		);
	});

	test("a world row says world and the comment keeps its prose", () => {
		scene(
			{ update, view },
			given(modelAt()),
			Mount.resolveAll(...MOUNTS),
			expect(text("world")).toExist(),
			expect(text("the front arc eats the beam; switching.")).toExist(),
			expect(text("bo")).toExist(),
		);
	});

	test("the spectator filter drops the per-tick leak", () => {
		scene(
			{ update, view },
			given(modelAt()),
			Mount.resolveAll(...MOUNTS),
			expect(text("1 leaked · −5 health")).not.toExist(),
		);
	});

	test("the rail folds on the handle", () => {
		const folded = { ...modelAt(), railOpen: false };
		scene(
			{ update, view },
			given(folded),
			Mount.resolveAll(...MOUNTS),
			expect(text("feed")).toExist(),
		);
	});
});

describe("the Game screen", () => {
	test("the wave line, the time read, the stats row and the players show", () => {
		scene(
			{ update, view },
			given(modelAt()),
			Mount.resolveAll(...MOUNTS),
			expect(text("kills 4")).toExist(),
			expect(text("deaths 2")).toExist(),
			expect(text(`time ${clockText(hud())}`)).toExist(),
			expect(text("health")).toExist(),
			expect(text("4")).toExist(),
			expect(text("time elapsed")).toExist(),
			expect(text("players")).toExist(),
		);
	});

	test("an empty world renders the honest dashes", () => {
		const empty = {
			...modelAt(),
			hud: hud({
				wave: 0,
				tick: 0,
				roster: [],
				players: [],
				elapsedTicks: 0,
				counters: { health: 0, kills: 0, deaths: 0, waveKills: 0 },
			}),
		};
		scene(
			{ update, view },
			given(empty),
			Mount.resolveAll(ARENA_NEUTRAL),
			expect(text(`—`)).toExist(),
			expect(text("no players yet")).toExist(),
		);
	});
});

describe("selection-viewer-by-kind", () => {
	test("a tower shows the Module preview and its owner", () => {
		const selecting = {
			...modelAt(),
			selection: Option.some({ tag: "tower" as const, id: 1 }),
		};
		scene(
			{ update, view },
			given(selecting),
			Mount.resolveAll(ARENA_NEUTRAL, CANVAS),
			expect(text("viewer")).toExist(),
			expect(text("ada owns tower 1")).toExist(),
			expect(text("inspector")).toExist(),
			expect(text("owner")).toExist(),
			expect(text("ada")).toExist(),
			expect(text("kills")).toExist(),
			expect(text("damage")).toExist(),
		);
	});

	test("a player shows the name and colour; the inspector reads the purse", () => {
		const selecting = {
			...modelAt(),
			selection: Option.some({ tag: "player" as const, id: 2 }),
		};
		scene(
			{ update, view },
			given(selecting),
			Mount.resolveAll(...MOUNTS),
			expect(text("bo")).toExist(),
			expect(text("credits")).toExist(),
			expect(text("42")).toExist(),
			expect(text("towers")).toExist(),
			expect(text("energy")).toExist(),
		);
	});

	test("an enemy shows its glyph and names its boss buff from the pool", () => {
		const selecting = {
			...modelAt(),
			selection: Option.some({ tag: "enemy" as const, id: "9" }),
			enemyRead: {
				kind: "chaser",
				hp: 2,
				maxHp: 3,
				boss: 0,
				spawnWave: 10,
			},
		};
		scene(
			{ update, view },
			given(selecting),
			Mount.resolveAll(...MOUNTS),
			expect(text("chaser")).toExist(),
			expect(text("extra health +50%")).toExist(),
			expect(text("health")).toExist(),
		);
	});

	test("nothing selected: the panels show their empty states", () => {
		scene(
			{ update, view },
			given(modelAt()),
			Mount.resolveAll(...MOUNTS),
			expect(text("nothing selected — click the arena")).toExist(),
			expect(text("nothing selected — click a tower, a player or an enemy")).toExist(),
		);
	});
});

describe("pregame-overlay-shows-roster-and-rate", () => {
	test("the overlay shows the roster, the live rate and the start button", () => {
		const pregame = {
			...modelAt(),
			hud: hud({
				phase: "Pregame",
				wave: 0,
				players: [playerRow(1, "ada"), playerRow(2, "bo", "#3fc9ec")],
			}),
		};
		scene(
			{ update, view },
			given(pregame),
			Mount.resolveAll(ARENA_NEUTRAL),
			expect(text("harness-td")).toExist(),
			expect(text("waiting for players…")).toExist(),
			expect(text("ada")).toExist(),
			expect(text("bo")).toExist(),
			expect(text("kill reward ×0.75 at this roster")).toExist(),
			expect(text("start")).toExist(),
		);
	});

	test("the rate follows the roster and the button waits for the first join (R8)", () => {
		const lone = {
			...modelAt(),
			hud: hud({
				phase: "Pregame",
				players: [playerRow(1, "ada")],
			}),
		};
		scene(
			{ update, view },
			given(lone),
			Mount.resolveAll(ARENA_NEUTRAL),
			expect(text("kill reward ×1 at this roster")).toExist(),
			expect(text("start")).toExist(),
		);
		const empty = {
			...modelAt(),
			hud: hud({ phase: "Pregame", players: [] }),
		};
		scene(
			{ update, view },
			given(empty),
			Mount.resolveAll(ARENA_NEUTRAL),
			expect(text("no players yet")).toExist(),
			expect(text("kill reward ×1 at this roster")).toExist(),
		);
	});

	test("the running world shows no overlay", () => {
		scene(
			{ update, view },
			given(modelAt()),
			Mount.resolveAll(...MOUNTS),
			expect(text("waiting for players…")).not.toExist(),
			expect(text("kill reward ×0.75 at this roster")).not.toExist(),
		);
	});
});

describe("the read-only screens", () => {
	test("the modules screen lists what runs, by player", () => {
		const modules = { ...modelAt(), screen: "modules" as const };
		scene(
			{ update, view },
			given(modules),
			expect(text("modules")).toExist(),
			expect(text("tower 1")).toExist(),
			expect(text("live")).toExist(),
			expect(text("staged")).toExist(),
		);
	});

	test("the upgrades screen carries the two ladders per player", () => {
		const upgrades = { ...modelAt(), screen: "upgrades" as const };
		scene(
			{ update, view },
			given(upgrades),
			expect(text("upgrades")).toExist(),
			expect(text("ada")).toExist(),
			expect(text("energy cap")).toExist(),
			expect(text("tower cap")).toExist(),
			expect(text("tier 1 · cap 30")).toExist(),
		);
	});
});


