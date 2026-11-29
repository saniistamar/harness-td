// The screens' scene suite (027 D12): the navbar's connection truth, the
// Game screen — the feed rail, the wave line, the right column, the
// selection's viewer and inspector — and the Pregame overlay. The screens
// are pure in the model; the arena and the canvas are mounts.

import { Option } from "effect";
import {
	click,
	expect,
	given,
	Mount,
	role,
	scene,
	selector,
	text,
} from "foldkit/scene";
import { expect as assert, describe, test } from "vitest";
import { ArenaMount, TowerCameraMount } from "../arena/mounts";
import { InspectorCanvasMount } from "../canvas/mount";
import { bossAt } from "../game/bosses";
import { init, update, view } from "../main";
import { Message } from "./../message";
import type { HudSummaryRow } from "../message";
import { clockText } from "./game";

const base = init().model;

const rosterEntry = (
	id: number,
	program: "live" | "staged" | "idle" = "live",
	module: Partial<HudSummaryRow["roster"][number]> = {},
): HudSummaryRow["roster"][number] => ({
	id,
	x: 0,
	y: 0,
	owner: 1,
	restarting: false,
	program,
	kills: 3,
	damage: 240,
	label: "",
	draw: 0,
	loadedTick: 0,
	summary: "",
	...module,
});

const playerRow = (
	id: number,
	name: string,
	colour = "#40d0b0",
	overrides: Partial<HudSummaryRow["players"][number]> = {},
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
	...overrides,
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
			text: "tower 1 program live",
			details: "tower: 1 · module: boot.json · draw: 12",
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
const ARENA_NEUTRAL = [
	ArenaMount,
	Message.ProcessDied({ name: "arena" }),
] as const;
const CANVAS = [
	InspectorCanvasMount,
	Message.ProcessDied({ name: "canvas" }),
] as const;
const TOWER_CAM = [
	TowerCameraMount,
	Message.ProcessDied({ name: "tower-cam" }),
] as const;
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
		const connecting = {
			...modelAt(),
			status: { _tag: "Connecting" } as const,
		};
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
	test("a player row carries the title, the facts and the chosen details", () => {
		scene(
			{ update, view },
			given(modelAt()),
			Mount.resolveAll(...MOUNTS),
			expect(text("ada")).toExist(),
			// The headline is the one title; the load's own facts read
			// structured below it.
			expect(text("tower 1 program live")).toExist(),
			expect(text("module")).toExist(),
			expect(text("boot.json")).toExist(),
			// R47: the per-row clock is gone — the stopwatch is the one.
			expect(selector(".feed-tick")).not.toExist(),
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

	test("the spectator filter renders the folded leak burst (027 R49)", () => {
		scene(
			{ update, view },
			given(modelAt()),
			Mount.resolveAll(...MOUNTS),
			expect(text("1 leaked")).toExist(),
			expect(text("−5 health")).toExist(),
		);
	});

	test("the rail carries no collapse handle (the native scrollbar is the one)", () => {
		scene(
			{ update, view },
			given(modelAt()),
			Mount.resolveAll(...MOUNTS),
			expect(selector(".rail-handle")).not.toExist(),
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
			// R44: the counters' labels sit in the 10px uppercase mono plane,
			// their values beside them.
			expect(text("kills")).toExist(),
			expect(text("4")).toExist(),
			expect(text("deaths")).toExist(),
			expect(text("2")).toExist(),
			expect(text("time")).toExist(),
			expect(text(clockText(hud()))).toExist(),
			expect(text("health")).toExist(),
			// The Health read is current over total (the same mirrored max).
			expect(text("100")).toExist(),
			expect(text("/100")).toExist(),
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

	test("a player has no viewer; the inspector reads the purse and the two tiers", () => {
		const selecting = {
			...modelAt(),
			selection: Option.some({ tag: "player" as const, id: 2 }),
		};
		scene(
			{ update, view },
			given(selecting),
			Mount.resolveAll(...MOUNTS),
			// The chip already wears the name and the colour: no viewer.
			expect(text("viewer")).not.toExist(),
			expect(text("credits")).toExist(),
			expect(text("42")).toExist(),
			expect(text("towers")).toExist(),
			// 027 R49: the cap read names its subject; the two tier
			// counters sit on rows of their own.
			expect(text("energy cap")).toExist(),
			expect(text("energy tier")).toExist(),
			expect(text("tower tier")).toExist(),
		);
	});

	test("the arena mount carries the pick, so the canvas can ring it", () => {
		const selecting = {
			...modelAt(),
			selection: Option.some({ tag: "tower" as const, id: 1 }),
		};
		scene(
			{ update, view },
			given(selecting),
			Mount.resolveAll(ARENA_NEUTRAL, CANVAS),
			expect(selector('[data-selected="towers:1"]')).toExist(),
		);
		scene(
			{ update, view },
			given(modelAt()),
			Mount.resolveAll(...MOUNTS),
			expect(selector('[data-selected="towers:1"]')).not.toExist(),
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

	test("nothing selected: the panels render empty (R44 — no teaching copy)", () => {
		scene(
			{ update, view },
			given(modelAt()),
			Mount.resolveAll(...MOUNTS),
			expect(text("nothing selected — click the arena")).not.toExist(),
			expect(
				text("nothing selected — click a tower, a player or an enemy"),
			).not.toExist(),
			expect(text("viewer")).toExist(),
			expect(text("inspector")).toExist(),
		);
	});
});

describe("pregame-overlay-shows-roster-and-rate", () => {
	test("the overlay shows the plate, the bare band, the roster and the rate (R44)", () => {
		const pregame = {
			...modelAt(),
			joinUrl: "http://host:8080",
			joinCode: "party-joust-7",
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
			// The band renders bare: no doors, no truth, no wordmark — the
			// wireframe's "navbar only". The plate is the screen.
			expect(text("game")).not.toExist(),
			expect(text("modules")).not.toExist(),
			expect(text("upgrades")).not.toExist(),
			expect(text("online")).not.toExist(),
			// The plate: the brand cascade (per-letter), the join steps, the
			// injected URL and code as mono lines (R45), the roster, the
			// rate, the start button.
			expect(selector(".banner-cells")).toExist(),
			expect(text("waiting for players…")).toExist(),
			expect(text("http://host:8080")).toExist(),
			expect(text("party-joust-7")).toExist(),
			expect(text("ada")).toExist(),
			expect(text("bo")).toExist(),
			expect(text("kill reward ×0.75 at this roster")).toExist(),
			expect(text("start")).toExist(),
		);
	});

	test("the plate without injected values renders the steps alone", () => {
		const pregame = {
			...modelAt(),
			hud: hud({ phase: "Pregame", wave: 0, players: [] }),
		};
		scene(
			{ update, view },
			given(pregame),
			Mount.resolveAll(ARENA_NEUTRAL),
			expect(text("no players yet")).toExist(),
			expect(text("kill reward ×1 at this roster")).toExist(),
			expect(selector(".pregame-line")).not.toExist(),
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

describe("modules-screen-lists-what-runs-by-player", () => {
	const modulesAt = (overrides: Partial<typeof base> = {}): typeof base => ({
		...modelAt(),
		screen: "modules" as const,
		hud: hud({
			roster: [
				rosterEntry(1, "live", {
					label: "boot",
					draw: 12,
					loadedTick: 380,
					summary: "5 nodes · bullet",
				}),
				rosterEntry(2, "staged", {
					label: "wall",
					draw: 9.5,
					loadedTick: 400,
					summary: "4 nodes · beam",
				}),
				rosterEntry(3, "idle", { owner: 2 }),
			],
		}),
		...overrides,
	});

	test("the list reads each player's Towers and their Modules' fields", () => {
		scene(
			{ update, view },
			given(modulesAt()),
			expect(text("tower 1")).toExist(),
			expect(text("boot")).toExist(),
			expect(text("5 nodes · bullet")).toExist(),
			expect(text("draw 12")).toExist(),
			expect(text("tick 380")).toExist(),
			expect(text("live")).toExist(),
			expect(text("tower 2")).toExist(),
			expect(text("draw 9.5")).toExist(),
			expect(text("staged")).toExist(),
			expect(text("tower 3")).toExist(),
			expect(text("idle")).toExist(),
		);
	});

	test("the player filter narrows the list to one player's runs", () => {
		scene(
			{ update, view },
			given(modulesAt()),
			click(role("button", { name: "bo" })),
			expect(text("tower 3")).toExist(),
			expect(text("tower 1")).not.toExist(),
			expect(text("tower 2")).not.toExist(),
		);
	});

	test("the loaded/not toggle drops the idle towers", () => {
		scene(
			{ update, view },
			given(modulesAt()),
			click(role("button", { name: "loaded only" })),
			expect(text("tower 1")).toExist(),
			expect(text("tower 2")).toExist(),
			expect(text("tower 3")).not.toExist(),
		);
	});

	test("the reading area answers the selected Tower with the camera and the graph", () => {
		const selecting = {
			...modulesAt(),
			selection: Option.some({ tag: "tower" as const, id: 1 }),
		};
		scene(
			{ update, view },
			given(selecting),
			Mount.resolveAll(CANVAS, TOWER_CAM),
			expect(text("no module selected")).not.toExist(),
			expect(selector('[aria-label="tower camera"]')).toExist(),
			expect(selector('[aria-label="read-only program graph"]')).toExist(),
		);
		scene(
			{ update, view },
			given({ ...selecting, selection: Option.none() }),
			expect(text("no module selected — click a tower's row")).toExist(),
		);
	});
});

describe("upgrades-screen-bars-and-detail", () => {
	const upgradesAt = (overrides: Partial<typeof base> = {}): typeof base => ({
		...modelAt(),
		screen: "upgrades" as const,
		...overrides,
	});

	test("the two ladders read as bars with their tiers and caps", () => {
		scene(
			{ update, view },
			given(upgradesAt()),
			expect(text("energy cap")).toExist(),
			expect(text("tower cap")).toExist(),
			expect(text("tier 1 · cap 30")).toExist(),
			expect(text("tier 0 · cap 6")).toExist(),
		);
	});

	test("the detail panel answers the selected ladder off the data", () => {
		scene(
			{ update, view },
			given(upgradesAt()),
			click(role("button", { name: "energy cap tier" })),
			expect(text("tier 2 · 80c")).toExist(),
			expect(text("+2 cap")).toExist(),
		);
	});

	test("a bounded ladder at its bound reads maxed", () => {
		const maxed = {
			...modelAt(),
			screen: "upgrades" as const,
			hud: hud({
				players: [
					playerRow(1, "ada", "#40d0b0", {
						towerTier: 4,
						towerCap: 10,
					}),
					playerRow(2, "bo", "#3fc9ec"),
				],
			}),
		};
		scene(
			{ update, view },
			given(maxed),
			click(role("button", { name: "tower cap tier" })),
			expect(text("maxed — 4 tiers")).toExist(),
		);
	});
});

describe("boss-flag-on-wave-line", () => {
	test("a boss round flags on the wave line", () => {
		const bossWave = { ...modelAt(), hud: hud({ wave: 10, boss: true }) };
		scene(
			{ update, view },
			given(bossWave),
			Mount.resolveAll(...MOUNTS),
			expect(text("boss")).toExist(),
		);
	});

	test("a plain wave carries no flag", () => {
		scene(
			{ update, view },
			given(modelAt()),
			Mount.resolveAll(...MOUNTS),
			expect(text("boss")).not.toExist(),
		);
	});
});

describe("boss-click-names-buff", () => {
	test("a clicked carrier names its buff — kind, family, magnitude at its wave", () => {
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

	test("a resist carrier names the family and the magnitude at its wave", () => {
		const selecting = {
			...modelAt(),
			selection: Option.some({ tag: "enemy" as const, id: "11" }),
			enemyRead: {
				kind: "tank",
				hp: 8,
				maxHp: 9,
				boss: 2,
				spawnWave: 30,
			},
		};
		scene(
			{ update, view },
			given(selecting),
			Mount.resolveAll(...MOUNTS),
			expect(text("resist beam 30%")).toExist(),
		);
	});

	test("the viewer's glyph washes with the pool's tint", () => {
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
		const tint = bossAt(0)?.tint;
		assert(tint !== undefined);
		scene(
			{ update, view },
			given(selecting),
			Mount.resolveAll(...MOUNTS),
			expect(selector(`path[fill="${tint}"]`)).toExist(),
		);
	});
});
