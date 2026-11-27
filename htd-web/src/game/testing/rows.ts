// Shared fixtures for the beside-code suites (008 D12): complete binding
// rows (no casts — the real Identity and Timestamp), a scriptable clock,
// and the microtask flush that drains a burst's transaction close.

import { Identity, Timestamp } from "spacetimedb";
import type {
	Beam,
	Enemy,
	JournalRow,
	Module,
	Projectile,
	Run,
	WaveModifier,
	WaveSplit,
	WaveState,
	World,
} from "../../module_bindings/types";
import type { Clock, FrameMs } from "../db/clock";

export function enemy(
	id: number,
	x: number,
	y: number,
	overrides: Partial<Enemy> = {},
): Enemy {
	return {
		id: BigInt(id),
		identity: new Identity(BigInt(id)),
		kind: "chaser",
		spawnWave: 1,
		x,
		y,
		hp: 3,
		r: 10,
		speed: 0.6,
		elite: false,
		...overrides,
	};
}

export function projectile(
	id: number,
	x: number,
	y: number,
	overrides: Partial<Projectile> = {},
): Projectile {
	return {
		id: BigInt(id),
		identity: new Identity(BigInt(id)),
		kind: "bolt",
		x,
		y,
		vx: 1,
		vy: 0,
		dmg: 1,
		splash: 0,
		r: 3.5,
		ttl: 10,
		...overrides,
	};
}

export function moduleRow(
	id: number,
	x: number,
	y: number,
	overrides: Partial<Module> = {},
): Module {
	return {
		id,
		identity: new Identity(BigInt(id)),
		x,
		y,
		heading: 0,
		targetMode: "nearest",
		programJson: '{"version":1}',
		pendingJson: "",
		frameNode: "",
		frameKey: "",
		frameTicks: 0,
		frameDeg: 0,
		frameT: 0,
		frameCond: false,
		frameWeapon: "bolt",
		frameMode: "nearest",
		frameTx: 0,
		frameTy: 0,
		frameDigest: "",
		frameOccupied: 0,
		decision: 0,
		restarting: false,
		latch: "[]",
		currentNode: "",
		...overrides,
	};
}

export function worldRow(
	tickNo: number,
	overrides: Partial<World> = {},
): World {
	return {
		identity: new Identity(1n),
		integrity: 100,
		resource: 30,
		wave: 1,
		highestWave: 1,
		tickNo: BigInt(tickNo),
		nextId: 1n,
		nextModuleId: 1,
		lastTickAt: new Timestamp(BigInt(tickNo) * 50_000n),
		pauseSkips: 0n,
		restarts: 0n,
		kills: 0n,
		leaks: 0,
		waveKills: 0,
		waveBountyPaid: 0,
		ownedTechs: [],
		oracleDegraded: false,
		runStartTick: 0n,
		runOrdinal: 1n,
		...overrides,
	};
}

export function runRow(ordinal: number, overrides: Partial<Run> = {}): Run {
	return {
		id: BigInt(ordinal),
		identity: new Identity(1n),
		runStartTick: 0n,
		restarts: 0n,
		...overrides,
	};
}

export function splitRow(
	wave: number,
	clearTick: number,
	overrides: Partial<WaveSplit> = {},
): WaveSplit {
	return {
		id: BigInt(wave),
		identity: new Identity(1n),
		run: 1n,
		wave,
		clearTick: BigInt(clearTick),
		restarts: 0n,
		...overrides,
	};
}

export function journalRow(
	id: number,
	tick: number,
	kind: string,
	text: string,
	overrides: Partial<JournalRow> = {},
): JournalRow {
	return {
		id: BigInt(id),
		identity: new Identity(1n),
		tick: BigInt(tick),
		kind,
		text,
		...overrides,
	};
}

export function beam(
	id: number,
	x1: number,
	y1: number,
	x2: number,
	y2: number,
	overrides: Partial<Beam> = {},
): Beam {
	return {
		id: BigInt(id),
		identity: new Identity(BigInt(id)),
		x1,
		y1,
		x2,
		y2,
		ttl: 5,
		...overrides,
	};
}

export function waveState(modifier: WaveModifier): WaveState {
	return {
		identity: new Identity(1n),
		modifier,
		elitesSpawned: 0,
		budget: 12,
		slots: 2,
		slotReady: [0, 20],
	};
}

export const neutralModifier: WaveModifier = {
	event: { tag: "None" },
	spawnIntervalMult: 1,
	hpMult: 1,
	speedMult: 1,
	mixShift: [0, 0, 0],
	elites: false,
};

/** A clock the test drives: set `now` before each burst. */
export function scriptedClock(): {
	clock: Clock;
	now: () => void;
	set: (ms: number) => void;
} {
	let nowMs = 0;
	return {
		clock: { now: () => nowMs as FrameMs },
		now: () => nowMs,
		set: (ms: number) => {
			nowMs = ms;
		},
	};
}

/** Drain the transaction-dispatch microtask (the burst closes one hop after
 *  its last callback). Two hops: the close runs, then its effects land. */
export const flush = async (): Promise<void> => {
	await Promise.resolve();
	await Promise.resolve();
};
