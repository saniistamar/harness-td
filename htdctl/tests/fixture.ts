// The golden fixtures: one world mid-run, two seats on the roster, the
// boot catalog, a feed window, and a populated arena. Every value is
// hand-authored to exercise one field of the format contract.

import type {
	BoardData,
	CatalogData,
	FeedData,
	StateData,
} from "../src/types.js";

export const stateFixture: StateData = {
	world: {
		tick: 2680,
		runStartTick: 0,
		clock: "02:14",
		phase: "running",
		wave: 3,
		highest: 4,
		run: 1,
		health: 88.4,
		boss: false,
		credits: 240.2,
		incomePerMin: 41,
		energyLive: 16,
		energyReserved: 9,
		energyCap: 34,
		towers: 2,
		towerCap: 7,
		nextPlace: 40,
		kills: 34,
		waveKills: 12,
		bountyLeft: 9.3,
		leaks: 6,
		restarts: 1,
		approach: 412,
		budget: 60,
		slots: 2,
	},
	epochs: [
		{
			tick: 300,
			counters: { wave: 1, kills: 12, leaks: 2, health: 65, credits: 90 },
		},
		{
			tick: 1200,
			counters: { wave: 2, kills: 22, leaks: 5, health: 76, credits: 170 },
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
		health: 88.4,
		credits: 240.2,
	},
	mind: {
		degraded: false,
		answers: [
			{ source: "jev", model: "jev-latest", ageMs: 134_000 },
			{ source: "fallback", model: "none", ageMs: 252_000 },
		],
	},
	towers: [
		{
			id: 1,
			x: 200,
			y: 0,
			owner: 1,
			ownerName: "dia",
			ownerColour: "#40d0b0",
			mine: true,
			kills: 21,
			damage: 4120.5,
			live: true,
			staged: false,
			draw: 7,
			label: "boot",
			node: "n3",
		},
		{
			id: 2,
			x: 600,
			y: 0,
			owner: 2,
			ownerName: "vesper",
			ownerColour: "#3fc9ec",
			mine: false,
			kills: 13,
			damage: 1980,
			live: true,
			staged: true,
			draw: 9,
			label: "spinner",
			node: "w1",
		},
	],
	roster: [
		{
			id: 1,
			name: "dia",
			colour: "#40d0b0",
			credits: 240.2,
			energyCap: 34,
			energyUsed: 16,
			towerCap: 7,
			energyTier: 2,
			towerTier: 1,
		},
		{
			id: 2,
			name: "vesper",
			colour: "#3fc9ec",
			credits: 118.4,
			energyCap: 30,
			energyUsed: 9,
			towerCap: 6,
			energyTier: 0,
			towerTier: 0,
		},
	],
	you: { id: 1, name: "dia", colour: "#40d0b0" },
	ladders: [
		{
			node: "energyTier",
			label: "energy cap tier",
			tier: 2,
			cap: 34,
			cost: 160,
			bound: null,
		},
		{
			node: "towerTier",
			label: "tower cap tier",
			tier: 1,
			cap: 7,
			cost: 120,
			bound: 4,
		},
	],
	feedTail: [
		{
			id: 1,
			tick: 2400,
			kind: "load_accepted",
			actor: 1,
			text: "tower 1 · boot · 7/34 staged",
			details: "tower: 1 · module: boot · draw: 7",
		},
		{
			id: 2,
			tick: 2500,
			kind: "leak",
			actor: 0,
			text: "1 leaked · −5 health · 95 left",
			details: "count: 1 · damage: 5 · health: 95",
		},
		{
			id: 3,
			tick: 2600,
			kind: "agent",
			actor: 2,
			text: "the front arc eats the beam; switching.",
			details: "",
		},
	],
	stamp: { tick: 2680, clock: "02:14", ageMs: 400, tone: null },
};

/** A pregame world: no run yet, the roster forming (027 D13). */
export const pregameFixture: StateData = {
	...stateFixture,
	world: {
		tick: 0,
		runStartTick: 0,
		clock: "00:00",
		phase: "pregame",
		wave: 0,
		highest: 0,
		run: 0,
		health: 100,
		boss: false,
		credits: 30,
		incomePerMin: null,
		energyLive: 0,
		energyReserved: 0,
		energyCap: 30,
		towers: 0,
		towerCap: 6,
		nextPlace: 10,
		kills: 0,
		waveKills: 0,
		bountyLeft: 0,
		leaks: 0,
		restarts: 0,
		approach: null,
		budget: null,
		slots: 0,
	},
	splits: [],
	epochs: [],
	modifier: null,
	sinceLastRead: null,
	mind: { degraded: false, answers: [] },
	towers: [],
	roster: [
		{
			id: 1,
			name: "dia",
			colour: "#40d0b0",
			credits: 30,
			energyCap: 30,
			energyUsed: 0,
			towerCap: 6,
			energyTier: 0,
			towerTier: 0,
		},
	],
	ladders: [
		{
			node: "energyTier",
			label: "energy cap tier",
			tier: 0,
			cap: 30,
			cost: 40,
			bound: null,
		},
		{
			node: "towerTier",
			label: "tower cap tier",
			tier: 0,
			cap: 6,
			cost: 60,
			bound: 4,
		},
	],
	feedTail: [],
	stamp: { tick: 0, clock: "00:00", ageMs: 400, tone: null },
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

export const feedFixture: FeedData = {
	runStartTick: 0,
	tape: false,
	rows: [
		{
			id: 1,
			tick: 300,
			kind: "load_accepted",
			actor: 1,
			text: "tower 1 · boot · 7/34 staged",
			details: "tower: 1 · module: boot · draw: 7",
		},
		{
			id: 2,
			tick: 900,
			kind: "leak",
			actor: 0,
			text: "2 leaked · −10 health · 90 left",
			details: "",
		},
		{
			id: 3,
			tick: 1200,
			kind: "core_death",
			actor: 0,
			text: "health depleted · wave 3 restarts · restart 1 this run",
			details: "wave: 3 · restart: 1",
		},
		{
			id: 4,
			tick: 1260,
			kind: "reset",
			actor: 2,
			text: "world reset · run 2 · wave 1 · roster 2",
			details: "run: 2 · wave: 1 · roster: 2",
		},
	],
};

/** The roster names a feed answer carries, for the lines' voices. */
export const feedNames = { 1: "dia", 2: "vesper" } as Record<string, string>;

export const boardFixture: BoardData = {
	tick: 2680,
	wave: 3,
	health: 88.4,
	towers: [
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

/** A minted seat, as the join route returns it (027 R4). */
export const joinFixture = { id: 3, name: "mem", colour: "#6a8df5" };
