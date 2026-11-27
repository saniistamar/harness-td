// The boundary codec of D5 (008 P5.1). TinyBase cells hold string, number,
// boolean, null, object, and array — never bigint, never Uint8Array. The
// codec encodes u64/bigint ids as decimal strings, binary identities as hex
// strings, and timestamps as millisecond numbers; decoding restores the
// binding's type, and byte equality is the test.
//
// The binding's row objects are never stored: an entity's id lives in the
// row id (its decimal string), so no id cell is stored twice.

import { Identity, Timestamp } from "spacetimedb";
import type { Row } from "tinybase/store";
import type {
	Beam,
	Enemy,
	JournalRow,
	Module,
	Projectile,
	Run,
	WaveSplit,
	WaveState,
	World,
} from "../../module_bindings/types";
import type {
	EncodedBeam,
	EncodedEnemy,
	EncodedJournalRow,
	EncodedModule,
	EncodedProjectile,
	EncodedRun,
	EncodedWaveSplit,
	EncodedWaveState,
	EncodedWorld,
} from "../schema";

// ---- primitives ----

/** u64 ids ride as decimal strings, u64-max included. */
export const encodeU64 = (id: bigint): string => id.toString(10);
export const decodeU64 = (cell: string): bigint => BigInt(cell);

/** Binary identities ride as hex strings; decoding restores the Identity
 *  and byte equality is the test. */
export const encodeIdentity = (identity: Identity): string =>
	identity.toHexString();
export const decodeIdentity = (hex: string): Identity =>
	Identity.fromString(hex);

/** Timestamps ride as millisecond numbers (the sim's clock is ms-grained,
 *  so the round trip is exact). */
export const encodeTimestamp = (timestamp: Timestamp): number =>
	Number(timestamp.toMillis());
export const decodeTimestamp = (millis: number): Timestamp =>
	new Timestamp(BigInt(millis) * 1000n);

// ---- cell readers (the schemas guarantee presence and type) ----

const str = (cells: Cells, key: string): string => cells[key] as string;
const num = (cells: Cells, key: string): number => cells[key] as number;
const bool = (cells: Cells, key: string): boolean => cells[key] as boolean;
const obj = <T>(cells: Cells, key: string): T => cells[key] as T;
/** Array cells (019 P5: ownedTechs, slotReady) ride verbatim. */
const arr = <T>(cells: Cells, key: string): T[] => cells[key] as T[];

// ---- worlds (singleton row) ----

export function encodeWorld(w: World): EncodedWorld {
	return {
		identity: encodeIdentity(w.identity),
		integrity: w.integrity,
		resource: w.resource,
		wave: w.wave,
		highestWave: w.highestWave,
		tickNo: encodeU64(w.tickNo),
		nextId: encodeU64(w.nextId),
		nextModuleId: w.nextModuleId,
		lastTickAt: encodeTimestamp(w.lastTickAt),
		pauseSkips: encodeU64(w.pauseSkips),
		restarts: encodeU64(w.restarts),
		kills: encodeU64(w.kills),
		leaks: w.leaks,
		waveKills: w.waveKills,
		waveBountyPaid: w.waveBountyPaid,
		ownedTechs: [...w.ownedTechs],
		oracleDegraded: w.oracleDegraded,
		runStartTick: encodeU64(w.runStartTick),
		runOrdinal: encodeU64(w.runOrdinal),
	};
}

export function decodeWorld(cells: Cells): World {
	return {
		identity: decodeIdentity(str(cells, "identity")),
		integrity: num(cells, "integrity"),
		resource: num(cells, "resource"),
		wave: num(cells, "wave"),
		highestWave: num(cells, "highestWave"),
		tickNo: decodeU64(str(cells, "tickNo")),
		nextId: decodeU64(str(cells, "nextId")),
		nextModuleId: num(cells, "nextModuleId"),
		lastTickAt: decodeTimestamp(num(cells, "lastTickAt")),
		pauseSkips: decodeU64(str(cells, "pauseSkips")),
		restarts: decodeU64(str(cells, "restarts")),
		kills: decodeU64(str(cells, "kills")),
		leaks: num(cells, "leaks"),
		waveKills: num(cells, "waveKills"),
		waveBountyPaid: num(cells, "waveBountyPaid"),
		ownedTechs: arr<string>(cells, "ownedTechs"),
		oracleDegraded: bool(cells, "oracleDegraded"),
		runStartTick: decodeU64(str(cells, "runStartTick")),
		runOrdinal: decodeU64(str(cells, "runOrdinal")),
	};
}

// ---- runs / waveSplits / journal (019 P6.1: id from the row id) ----

export function encodeRun(r: Run): EncodedRun {
	return {
		identity: encodeIdentity(r.identity),
		runStartTick: encodeU64(r.runStartTick),
		restarts: encodeU64(r.restarts),
	};
}

export function decodeRun(rowId: string, cells: Cells): Run {
	return {
		id: decodeU64(rowId),
		identity: decodeIdentity(str(cells, "identity")),
		runStartTick: decodeU64(str(cells, "runStartTick")),
		restarts: decodeU64(str(cells, "restarts")),
	};
}

export function encodeWaveSplit(s: WaveSplit): EncodedWaveSplit {
	return {
		identity: encodeIdentity(s.identity),
		run: encodeU64(s.run),
		wave: s.wave,
		clearTick: encodeU64(s.clearTick),
		restarts: encodeU64(s.restarts),
	};
}

export function decodeWaveSplit(rowId: string, cells: Cells): WaveSplit {
	return {
		id: decodeU64(rowId),
		identity: decodeIdentity(str(cells, "identity")),
		run: decodeU64(str(cells, "run")),
		wave: num(cells, "wave"),
		clearTick: decodeU64(str(cells, "clearTick")),
		restarts: decodeU64(str(cells, "restarts")),
	};
}

export function encodeJournalRow(j: JournalRow): EncodedJournalRow {
	return {
		identity: encodeIdentity(j.identity),
		tick: encodeU64(j.tick),
		kind: j.kind,
		text: j.text,
	};
}

export function decodeJournalRow(rowId: string, cells: Cells): JournalRow {
	return {
		id: decodeU64(rowId),
		identity: decodeIdentity(str(cells, "identity")),
		tick: decodeU64(str(cells, "tick")),
		kind: str(cells, "kind"),
		text: str(cells, "text"),
	};
}

// ---- waveStates (singleton row; the modifier object rides verbatim) ----

export function encodeWaveState(ws: WaveState): EncodedWaveState {
	return {
		identity: encodeIdentity(ws.identity),
		modifier: ws.modifier,
		elitesSpawned: ws.elitesSpawned,
		budget: ws.budget,
		slots: ws.slots,
		slotReady: [...ws.slotReady],
	};
}

export function decodeWaveState(cells: Cells): WaveState {
	return {
		identity: decodeIdentity(str(cells, "identity")),
		modifier: obj<EncodedWaveState["modifier"]>(cells, "modifier"),
		elitesSpawned: num(cells, "elitesSpawned"),
		budget: num(cells, "budget"),
		slots: num(cells, "slots"),
		slotReady: arr<number>(cells, "slotReady"),
	};
}

// ---- modules (id from the row id) ----

export function encodeModule(m: Module): EncodedModule {
	return {
		identity: encodeIdentity(m.identity),
		x: m.x,
		y: m.y,
		heading: m.heading,
		targetMode: m.targetMode,
		programJson: m.programJson,
		pendingJson: m.pendingJson,
		frameNode: m.frameNode,
		frameKey: m.frameKey,
		frameTicks: m.frameTicks,
		frameDeg: m.frameDeg,
		frameT: m.frameT,
		frameCond: m.frameCond,
		frameWeapon: m.frameWeapon,
		frameMode: m.frameMode,
		frameTx: m.frameTx,
		frameTy: m.frameTy,
		frameDigest: m.frameDigest,
		frameOccupied: m.frameOccupied,
		decision: m.decision,
		restarting: m.restarting,
		latch: m.latch,
		currentNode: m.currentNode,
	};
}

export function decodeModule(rowId: string, cells: Cells): Module {
	return {
		id: Number(rowId),
		identity: decodeIdentity(str(cells, "identity")),
		x: num(cells, "x"),
		y: num(cells, "y"),
		heading: num(cells, "heading"),
		targetMode: str(cells, "targetMode"),
		programJson: str(cells, "programJson"),
		pendingJson: str(cells, "pendingJson"),
		frameNode: str(cells, "frameNode"),
		frameKey: str(cells, "frameKey"),
		frameTicks: num(cells, "frameTicks"),
		frameDeg: num(cells, "frameDeg"),
		frameT: num(cells, "frameT"),
		frameCond: bool(cells, "frameCond"),
		frameWeapon: str(cells, "frameWeapon"),
		frameMode: str(cells, "frameMode"),
		frameTx: num(cells, "frameTx"),
		frameTy: num(cells, "frameTy"),
		frameDigest: str(cells, "frameDigest"),
		frameOccupied: num(cells, "frameOccupied"),
		decision: num(cells, "decision"),
		restarting: bool(cells, "restarting"),
		latch: str(cells, "latch"),
		currentNode: str(cells, "currentNode"),
	};
}

// ---- enemies (u64 id from the row id) ----

export function encodeEnemy(e: Enemy): EncodedEnemy {
	return {
		identity: encodeIdentity(e.identity),
		kind: e.kind,
		spawnWave: e.spawnWave,
		x: e.x,
		y: e.y,
		hp: e.hp,
		r: e.r,
		speed: e.speed,
		elite: e.elite,
	};
}

export function decodeEnemy(rowId: string, cells: Cells): Enemy {
	return {
		id: decodeU64(rowId),
		identity: decodeIdentity(str(cells, "identity")),
		kind: str(cells, "kind"),
		spawnWave: num(cells, "spawnWave"),
		x: num(cells, "x"),
		y: num(cells, "y"),
		hp: num(cells, "hp"),
		r: num(cells, "r"),
		speed: num(cells, "speed"),
		elite: bool(cells, "elite"),
	};
}

// ---- projectiles ----

export function encodeProjectile(p: Projectile): EncodedProjectile {
	return {
		identity: encodeIdentity(p.identity),
		kind: p.kind,
		x: p.x,
		y: p.y,
		vx: p.vx,
		vy: p.vy,
		dmg: p.dmg,
		splash: p.splash,
		r: p.r,
		ttl: p.ttl,
	};
}

export function decodeProjectile(rowId: string, cells: Cells): Projectile {
	return {
		id: decodeU64(rowId),
		identity: decodeIdentity(str(cells, "identity")),
		kind: str(cells, "kind"),
		x: num(cells, "x"),
		y: num(cells, "y"),
		vx: num(cells, "vx"),
		vy: num(cells, "vy"),
		dmg: num(cells, "dmg"),
		splash: num(cells, "splash"),
		r: num(cells, "r"),
		ttl: num(cells, "ttl"),
	};
}

// ---- beams ----

export function encodeBeam(b: Beam): EncodedBeam {
	return {
		identity: encodeIdentity(b.identity),
		x1: b.x1,
		y1: b.y1,
		x2: b.x2,
		y2: b.y2,
		ttl: b.ttl,
	};
}

export function decodeBeam(rowId: string, cells: Cells): Beam {
	return {
		id: decodeU64(rowId),
		identity: decodeIdentity(str(cells, "identity")),
		x1: num(cells, "x1"),
		y1: num(cells, "y1"),
		x2: num(cells, "x2"),
		y2: num(cells, "y2"),
		ttl: num(cells, "ttl"),
	};
}

/** A TinyBase row read back as the codec's cell map. */
export interface Cells {
	[cellId: string]: unknown;
}

export const cellsOf = (row: Row): Cells => row as Cells;
