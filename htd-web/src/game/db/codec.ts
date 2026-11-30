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
	FeedRow,
	Player,
	Projectile,
	Run,
	Tower,
	WaveSplit,
	WaveState,
	World,
} from "../../module_bindings/types";
import type {
	EncodedBeam,
	EncodedEnemy,
	EncodedFeedRow,
	EncodedPlayer,
	EncodedProjectile,
	EncodedRun,
	EncodedTower,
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
/** Array cells (slotReady) ride verbatim. */
const arr = <T>(cells: Cells, key: string): T[] => cells[key] as T[];

// ---- worlds (singleton row) ----

/** The session phase rides as its tag string (027 D4); decoding restores
 *  the tagged union. */
export const decodePhase = (cell: string): World["phase"] =>
	cell === "Running" ? { tag: "Running" } : { tag: "Pregame" };

export function encodeWorld(w: World): EncodedWorld {
	return {
		identity: encodeIdentity(w.identity),
		health: w.health,
		phase: w.phase.tag,
		rate: w.rate,
		nextPlayerId: w.nextPlayerId,
		wave: w.wave,
		highestWave: w.highestWave,
		tickNo: encodeU64(w.tickNo),
		nextId: encodeU64(w.nextId),
		nextTowerId: w.nextTowerId,
		lastTickAt: encodeTimestamp(w.lastTickAt),
		pauseSkips: encodeU64(w.pauseSkips),
		restarts: encodeU64(w.restarts),
		kills: encodeU64(w.kills),
		leaks: w.leaks,
		waveKills: w.waveKills,
		oracleDegraded: w.oracleDegraded,
		runStartTick: encodeU64(w.runStartTick),
		runOrdinal: encodeU64(w.runOrdinal),
	};
}

export function decodeWorld(cells: Cells): World {
	return {
		identity: decodeIdentity(str(cells, "identity")),
		health: num(cells, "health"),
		phase: decodePhase(str(cells, "phase")),
		rate: num(cells, "rate"),
		nextPlayerId: num(cells, "nextPlayerId"),
		wave: num(cells, "wave"),
		highestWave: num(cells, "highestWave"),
		tickNo: decodeU64(str(cells, "tickNo")),
		nextId: decodeU64(str(cells, "nextId")),
		nextTowerId: num(cells, "nextTowerId"),
		lastTickAt: decodeTimestamp(num(cells, "lastTickAt")),
		pauseSkips: decodeU64(str(cells, "pauseSkips")),
		restarts: decodeU64(str(cells, "restarts")),
		kills: decodeU64(str(cells, "kills")),
		leaks: num(cells, "leaks"),
		waveKills: num(cells, "waveKills"),
		oracleDegraded: bool(cells, "oracleDegraded"),
		runStartTick: decodeU64(str(cells, "runStartTick")),
		runOrdinal: decodeU64(str(cells, "runOrdinal")),
	};
}

// ---- runs / players / waveSplits / feed (019 P6.1: id from the row id) ----

export function encodeRun(r: Run): EncodedRun {
	return {
		identity: encodeIdentity(r.identity),
		runStartTick: encodeU64(r.runStartTick),
		restarts: encodeU64(r.restarts),
		roster: r.roster,
		rate: r.rate,
	};
}

export function decodeRun(rowId: string, cells: Cells): Run {
	return {
		id: decodeU64(rowId),
		identity: decodeIdentity(str(cells, "identity")),
		runStartTick: decodeU64(str(cells, "runStartTick")),
		restarts: decodeU64(str(cells, "restarts")),
		roster: num(cells, "roster"),
		rate: num(cells, "rate"),
	};
}

export function encodePlayer(p: Player): EncodedPlayer {
	return {
		identity: encodeIdentity(p.identity),
		paletteIndex: p.paletteIndex,
		name: p.name,
		colour: p.colour,
		credits: p.credits,
		energyCap: p.energyCap,
		energyUsed: p.energyUsed,
		towerCap: p.towerCap,
		energyTier: p.energyTier,
		towerTier: p.towerTier,
		wavePaid: p.wavePaid,
	};
}

export function decodePlayer(rowId: string, cells: Cells): Player {
	return {
		id: Number(rowId),
		identity: decodeIdentity(str(cells, "identity")),
		paletteIndex: num(cells, "paletteIndex"),
		name: str(cells, "name"),
		colour: str(cells, "colour"),
		credits: num(cells, "credits"),
		energyCap: num(cells, "energyCap"),
		energyUsed: num(cells, "energyUsed"),
		towerCap: num(cells, "towerCap"),
		energyTier: num(cells, "energyTier"),
		towerTier: num(cells, "towerTier"),
		wavePaid: num(cells, "wavePaid"),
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

export function encodeFeedRow(j: FeedRow): EncodedFeedRow {
	return {
		identity: encodeIdentity(j.identity),
		tick: encodeU64(j.tick),
		kind: j.kind,
		actor: j.actor,
		text: j.text,
		details: j.details,
		note: j.note,
		...(j.anchorX === undefined ? {} : { anchorX: j.anchorX }),
		...(j.anchorY === undefined ? {} : { anchorY: j.anchorY }),
	};
}

export function decodeFeedRow(rowId: string, cells: Cells): FeedRow {
	return {
		id: decodeU64(rowId),
		identity: decodeIdentity(str(cells, "identity")),
		tick: decodeU64(str(cells, "tick")),
		kind: str(cells, "kind"),
		actor: num(cells, "actor"),
		text: str(cells, "text"),
		details: str(cells, "details"),
		note: str(cells, "note"),
		anchorX:
			typeof cells.anchorX === "number" ? cells.anchorX : undefined,
		anchorY:
			typeof cells.anchorY === "number" ? cells.anchorY : undefined,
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
		boss: ws.boss,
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
		boss: bool(cells, "boss"),
	};
}

// ---- towers (id from the row id) ----

export function encodeTower(m: Tower): EncodedTower {
	return {
		identity: encodeIdentity(m.identity),
		owner: m.owner,
		placedCost: m.placedCost,
		kills: m.kills,
		damage: m.damage,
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

export function decodeTower(rowId: string, cells: Cells): Tower {
	return {
		id: Number(rowId),
		identity: decodeIdentity(str(cells, "identity")),
		owner: num(cells, "owner"),
		placedCost: num(cells, "placedCost"),
		kills: num(cells, "kills"),
		damage: num(cells, "damage"),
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
	const row: EncodedEnemy = {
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
	// The boss pool index is None on a plain body: the cell is absent,
	// never a null (cells hold no null here).
	if (e.boss !== undefined) row.boss = e.boss;
	return row;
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
		boss:
			cells.boss === undefined || cells.boss === null
				? undefined
				: num(cells, "boss"),
	};
}

// ---- projectiles ----

export function encodeProjectile(p: Projectile): EncodedProjectile {
	return {
		identity: encodeIdentity(p.identity),
		kind: p.kind,
		tower: p.tower,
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
		tower: num(cells, "tower"),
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
		tower: b.tower,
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
		tower: num(cells, "tower"),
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
