// The golden fixtures: one world mid-run, the boot catalog, a journal window,
// and a populated arena. Every value is hand-authored to exercise one field
// of the format contract.

import type {
	BoardData,
	CatalogData,
	JournalData,
	StateData,
} from "../src/types.js";

export const stateFixture: StateData = {
	world: {
		tick: 2680,
		runStartTick: 0,
		clock: "02:14",
		wave: 3,
		highest: 4,
		run: 1,
		integrity: 88.4,
		resource: 240.2,
		incomePerMin: 41,
		energyLive: 16,
		energyReserved: 9,
		energyCap: 24,
		modules: 2,
		moduleCap: 4,
		nextPlace: 40,
		kills: 34,
		waveKills: 12,
		bountyLeft: 18,
		leaks: 6,
		restarts: 1,
		approach: 412,
		budget: 60,
		slots: 2,
	},
	epochs: [
		{
			tick: 300,
			counters: { wave: 1, kills: 12, leaks: 2, integrity: 65, resource: 90 },
		},
		{
			tick: 1200,
			counters: { wave: 2, kills: 22, leaks: 5, integrity: 76, resource: 170 },
		},
	],
	splits: [
		{ wave: 1, clearTick: 1200, restarts: 0 },
		{ wave: 2, clearTick: 2600, restarts: 1 },
	],
	modifier: {
		event: "surge",
		hpMult: 1.2,
		speedMult: 1.1,
		spawnMult: 0.8,
		elites: false,
	},
	sinceLastRead: {
		wave: 2,
		kills: 30,
		leaks: 6,
		integrity: 88.4,
		resource: 240.2,
	},
	mind: {
		degraded: false,
		answers: [
			{ source: "jev", model: "jev-latest", ageMs: 134_000 },
			{ source: "fallback", model: "none", ageMs: 252_000 },
		],
	},
	modules: [
		{
			id: 1,
			x: 200,
			y: 0,
			live: true,
			staged: false,
			draw: 7,
			label: "boot.json",
			node: "n3",
		},
		{
			id: 2,
			x: 600,
			y: 0,
			live: true,
			staged: true,
			draw: 9,
			label: "spinner.json",
			node: "w1",
		},
	],
	tree: {
		owned: ["energy1", "energy2", "mod1", "beam", "bullet", "wave"],
		earnedNodes: 6,
		totalNodes: 24,
	},
	journalTail: [
		{
			id: 1,
			tick: 2400,
			kind: "load_accepted",
			text: "module 1 · boot.json · 9/24 staged",
		},
		{ id: 2, tick: 2500, kind: "leak", text: "1 leaked · −5 integrity" },
		{
			id: 3,
			tick: 2600,
			kind: "agent",
			text: "the front arc eats the beam; switching.",
		},
	],
	stamp: { tick: 2680, clock: "02:14", ageMs: 400, tone: null },
};

export const catalogFixture: CatalogData = {
	name: "nodes",
	count: 3,
	single: false,
	rows: [
		{
			id: "flow.start",
			json: JSON.stringify({ key: "flow.start", energy: 0, label: "start" }),
		},
		{
			id: "flow.rotate",
			json: JSON.stringify({ key: "flow.rotate", energy: 1, label: "rotate" }),
		},
		{ id: "flow.fire", json: JSON.stringify({ key: "flow.fire", energy: 2 }) },
	],
};

export const singleCatalogFixture: CatalogData = {
	name: "nodes",
	count: 3,
	single: true,
	rows: [
		{
			id: "flow.fire",
			json: JSON.stringify({ key: "flow.fire", energy: 2, label: "fire" }),
		},
	],
};

export const journalFixture: JournalData = {
	runStartTick: 0,
	tape: false,
	rows: [
		{
			id: 1,
			tick: 300,
			kind: "load_accepted",
			text: "module 1 · boot.json · 9/24 staged",
		},
		{ id: 2, tick: 900, kind: "leak", text: "2 leaked · −10 integrity" },
		{
			id: 3,
			tick: 1200,
			kind: "tower_death",
			text: "integrity depleted · wave 3 restarts · restart 1 this run",
		},
		{
			id: 4,
			tick: 1260,
			kind: "reset",
			text: "world reset · run 2 · boot module 1 @ (200, 0)",
		},
	],
};

export const boardFixture: BoardData = {
	tick: 2680,
	wave: 3,
	integrity: 88.4,
	resource: 240.2,
	modules: [
		{ id: 1, x: 200, y: 0, staged: false },
		{ id: 2, x: 600, y: 0, staged: true },
	],
	enemies: [
		{ kind: "chaser", x: -400, y: 300 },
		{ kind: "tank", x: 100, y: -600 },
	],
	spawns: [
		{ tick: 10, bearing: 0.785 },
		{ tick: 24, bearing: 2.4 },
	],
};
