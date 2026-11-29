// The game database: one TinyBase store with the declared schemas, its
// queries companion, and the typed accessors every consumer uses (008
// P5.1). The store is the only writer surface; handlers apply bursts
// through these accessors, projections read through them. Imports no DOM
// and no foldkit (008 D5).

import { createQueries, type Queries } from "tinybase/queries";
import { createStore, type Row, type Store } from "tinybase/store";
import type { EnemyReadRow } from "../../message";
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
import { EVENTS as TOKENS } from "../../tokens";
import {
	type EnemyMetaRow,
	type EventRow,
	enemyKey,
	type MotionRow,
	ROSTER_QUERY,
	TABLES,
	TABLES_SCHEMA,
	VALUE_IDS,
	VALUES_SCHEMA,
	WAVE_STATE_ROW_ID,
	WORLD_ROW_ID,
} from "../schema";
import {
	type Cells,
	cellsOf,
	decodeBeam,
	decodeEnemy,
	decodeFeedRow,
	decodePlayer,
	decodeProjectile,
	decodeRun,
	decodeTower,
	decodeWaveSplit,
	decodeWaveState,
	decodeWorld,
	encodeBeam,
	encodeEnemy,
	encodeFeedRow,
	encodePlayer,
	encodeProjectile,
	encodeRun,
	encodeTower,
	encodeWaveSplit,
	encodeWaveState,
	encodeWorld,
} from "./codec";

export interface GameStore {
	readonly store: Store;
	readonly queries: Queries;
}

/** The store with its schemas applied, plus the queries companion with the
 *  HUD's roster query defined once (008 D5): the store is the one writer
 *  surface, and a read path that writes would be a second one — the
 *  projections only read. */
export function createGameStore(): GameStore {
	const store = createStore()
		.setTablesSchema(TABLES_SCHEMA)
		.setValuesSchema(VALUES_SCHEMA);
	const queries = createQueries(store);
	queries.setQueryDefinition(ROSTER_QUERY, TABLES.towers, ({ select }) => {
		select("x");
		select("y");
		select("targetMode");
		select("restarting");
		// The Board's roster cell folds on the program state (008 P7.3): a
		// staged swap outranks a live program, an idle tower announces
		// itself (the old client's roster rule).
		select("programJson");
		select("pendingJson");
	});
	return { store, queries };
}

// ---- worlds / waveStates (singletons) ----

export function putWorld(db: GameStore, w: World): void {
	db.store.setRow(TABLES.worlds, WORLD_ROW_ID, { ...encodeWorld(w) });
}

export function readWorld(db: GameStore): World | null {
	return db.store.hasRow(TABLES.worlds, WORLD_ROW_ID)
		? decodeWorld(cellsOf(db.store.getRow(TABLES.worlds, WORLD_ROW_ID)))
		: null;
}

/** The world row's tick number, or null before the first world row. */
export function readWorldTick(db: GameStore): number | null {
	const w = readWorld(db);
	return w === null ? null : Number(w.tickNo);
}

export function putWaveState(db: GameStore, ws: WaveState): void {
	db.store.setRow(TABLES.waveStates, WAVE_STATE_ROW_ID, {
		...encodeWaveState(ws),
	});
}

export function readWaveState(db: GameStore): WaveState | null {
	return db.store.hasRow(TABLES.waveStates, WAVE_STATE_ROW_ID)
		? decodeWaveState(
				cellsOf(db.store.getRow(TABLES.waveStates, WAVE_STATE_ROW_ID)),
			)
		: null;
}

// ---- towers (row id = decimal id) ----

export function putTower(db: GameStore, m: Tower): void {
	db.store.setRow(TABLES.towers, m.id.toString(), { ...encodeTower(m) });
}

export function deleteTower(db: GameStore, id: number): void {
	db.store.delRow(TABLES.towers, id.toString());
}

export function readTower(db: GameStore, id: number): Tower | null {
	return db.store.hasRow(TABLES.towers, id.toString())
		? decodeTower(
				id.toString(),
				cellsOf(db.store.getRow(TABLES.towers, id.toString())),
			)
		: null;
}

export function readTowers(db: GameStore): Tower[] {
	return readRows(db, TABLES.towers, decodeTower);
}

// ---- enemies / projectiles (row id = decimal u64 id) ----

export function putEnemy(db: GameStore, e: Enemy): void {
	db.store.setRow(TABLES.enemies, e.id.toString(), { ...encodeEnemy(e) });
}

export function deleteEnemy(db: GameStore, id: bigint): void {
	db.store.delRow(TABLES.enemies, id.toString());
}

export function readEnemy(db: GameStore, id: bigint): Enemy | null {
	const key = id.toString();
	return db.store.hasRow(TABLES.enemies, key)
		? decodeEnemy(key, cellsOf(db.store.getRow(TABLES.enemies, key)))
		: null;
}

export function readEnemies(db: GameStore): Enemy[] {
	return readRows(db, TABLES.enemies, decodeEnemy);
}

export function putProjectile(db: GameStore, p: Projectile): void {
	db.store.setRow(TABLES.projectiles, p.id.toString(), {
		...encodeProjectile(p),
	});
}

export function deleteProjectile(db: GameStore, id: bigint): void {
	db.store.delRow(TABLES.projectiles, id.toString());
}

export function readProjectiles(db: GameStore): Projectile[] {
	return readRows(db, TABLES.projectiles, decodeProjectile);
}

// ---- beams (row id = decimal u64 id, the key) ----

export function putBeam(db: GameStore, b: Beam): void {
	db.store.setRow(TABLES.beams, b.id.toString(), { ...encodeBeam(b) });
}

export function deleteBeam(db: GameStore, id: bigint): void {
	db.store.delRow(TABLES.beams, id.toString());
}

export function readBeams(db: GameStore): Beam[] {
	return readRows(db, TABLES.beams, decodeBeam);
}

// ---- runs / players / waveSplits / feed (019 P6.1; row id = decimal id) ----

export function putRun(db: GameStore, r: Run): void {
	db.store.setRow(TABLES.runs, r.id.toString(), { ...encodeRun(r) });
}

/** The run row behind the world's live ordinal, or null before it lands. */
export function readRun(db: GameStore, ordinal: bigint): Run | null {
	const key = ordinal.toString();
	return db.store.hasRow(TABLES.runs, key)
		? decodeRun(key, cellsOf(db.store.getRow(TABLES.runs, key)))
		: null;
}

// ---- players (row id = decimal id) ----

export function putPlayer(db: GameStore, p: Player): void {
	db.store.setRow(TABLES.players, p.id.toString(), { ...encodePlayer(p) });
}

export function deletePlayer(db: GameStore, id: number): void {
	db.store.delRow(TABLES.players, id.toString());
}

export function readPlayer(db: GameStore, id: number): Player | null {
	const key = id.toString();
	return db.store.hasRow(TABLES.players, key)
		? decodePlayer(key, cellsOf(db.store.getRow(TABLES.players, key)))
		: null;
}

/** Every player row, ascending by id (the roster reads in join order). */
export function readPlayers(db: GameStore): Player[] {
	return readRows(db, TABLES.players, decodePlayer).sort((a, b) => a.id - b.id);
}

/** The selected enemy's viewer read (027 R7): the glyph's kind, the health
 *  pair, the boss pool index and the spawn wave. Null when the row is
 *  gone — the selection clears on it. */
export function readEnemyRead(db: GameStore, id: string): EnemyReadRow | null {
	const enemyId = BigInt(id);
	const row = readEnemy(db, enemyId);
	if (row === null) return null;
	const maxHp = readEnemyMeta(db, enemyKey(enemyId))?.maxHp ?? row.hp;
	return {
		kind: row.kind,
		hp: row.hp,
		maxHp,
		boss: row.boss ?? null,
		spawnWave: row.spawnWave,
	};
}

export function putWaveSplit(db: GameStore, s: WaveSplit): void {
	db.store.setRow(TABLES.waveSplits, s.id.toString(), {
		...encodeWaveSplit(s),
	});
}

/** Every split row, ascending by row id (the write order). The feed
 *  view filters by the live run ordinal; nothing needs a pre-filtered
 *  read. */
export function readWaveSplitRows(db: GameStore): WaveSplit[] {
	return db.store
		.getRowIds(TABLES.waveSplits)
		.map((key) =>
			decodeWaveSplit(key, cellsOf(db.store.getRow(TABLES.waveSplits, key))),
		)
		.sort((a, b) => (a.id < b.id ? -1 : 1));
}

export function putFeedRow(db: GameStore, j: FeedRow): void {
	db.store.setRow(TABLES.feed, j.id.toString(), { ...encodeFeedRow(j) });
}

/** The feed, ascending by row id (the write order; the cap already
 *  dropped the oldest). */
export function readFeedRows(db: GameStore): FeedRow[] {
	return db.store
		.getRowIds(TABLES.feed)
		.map((key) =>
			decodeFeedRow(key, cellsOf(db.store.getRow(TABLES.feed, key))),
		)
		.sort((a, b) => (a.id < b.id ? -1 : 1));
}

// ---- motion (row id = entity key) ----

export function putMotion(db: GameStore, key: string, row: MotionRow): void {
	db.store.setRow(TABLES.motion, key, { ...row });
}

export function deleteMotion(db: GameStore, key: string): void {
	db.store.delRow(TABLES.motion, key);
}

export function readMotion(db: GameStore, key: string): MotionRow | null {
	return db.store.hasRow(TABLES.motion, key)
		? typed<MotionRow>(db.store.getRow(TABLES.motion, key))
		: null;
}

/** Every motion record with its entity key. */
export function readMotionRows(db: GameStore): Array<[string, MotionRow]> {
	const rows: Array<[string, MotionRow]> = [];
	for (const key of db.store.getRowIds(TABLES.motion)) {
		rows.push([key, typed<MotionRow>(db.store.getRow(TABLES.motion, key))]);
	}
	return rows;
}

// ---- enemyMeta (the spawn-time mirror; row id = entity key) ----

export function putEnemyMeta(
	db: GameStore,
	key: string,
	meta: EnemyMetaRow,
): void {
	db.store.setRow(TABLES.enemyMeta, key, { ...meta });
}

export function deleteEnemyMeta(db: GameStore, key: string): void {
	db.store.delRow(TABLES.enemyMeta, key);
}

export function readEnemyMeta(db: GameStore, key: string): EnemyMetaRow | null {
	return db.store.hasRow(TABLES.enemyMeta, key)
		? typed<EnemyMetaRow>(db.store.getRow(TABLES.enemyMeta, key))
		: null;
}

// ---- events (ring, row id = decimal sequence) ----

export function putEvent(db: GameStore, event: EventRow): void {
	db.store.setRow(TABLES.events, event.seq.toString(), { ...event });
	capRing(db, event.seq);
}

/** The ring cap is a write-time token: the row that falls off is deleted
 *  here, not by a sweeper. */
function capRing(db: GameStore, seq: number): void {
	const floor = seq - TOKENS.ringCap;
	if (floor >= 1) db.store.delRow(TABLES.events, floor.toString());
}

export function readEvent(db: GameStore, seq: number): EventRow | null {
	return db.store.hasRow(TABLES.events, seq.toString())
		? typed<EventRow>(db.store.getRow(TABLES.events, seq.toString()))
		: null;
}

export function deleteEvent(db: GameStore, seq: number): void {
	db.store.delRow(TABLES.events, seq.toString());
}

export function readEventRows(db: GameStore): EventRow[] {
	return db.store
		.getRowIds(TABLES.events)
		.map((key) => typed<EventRow>(db.store.getRow(TABLES.events, key)));
}

// ---- store-level values ----

export function setEventSeq(db: GameStore, seq: number): void {
	db.store.setValue(VALUE_IDS.eventSeq, seq);
}

export function getEventSeq(db: GameStore): number {
	return (db.store.getValue(VALUE_IDS.eventSeq) as number | undefined) ?? 0;
}

export function setLastWorldAtMs(db: GameStore, atMs: number): void {
	db.store.setValue(VALUE_IDS.lastWorldAtMs, atMs);
}

export function getLastWorldAtMs(db: GameStore): number | null {
	return (
		(db.store.getValue(VALUE_IDS.lastWorldAtMs) as number | undefined) ?? null
	);
}

// ---- internals ----

/** The schemas guarantee a row's cells; readers cast to the declared row
 *  type in one place. */
function typed<T>(row: Row): T {
	return row as unknown as T;
}

function readRows<R>(
	db: GameStore,
	table: string,
	decode: (rowId: string, cells: Cells) => R,
): R[] {
	const rows: R[] = [];
	for (const key of db.store.getRowIds(table)) {
		rows.push(decode(key, cellsOf(db.store.getRow(table, key))));
	}
	return rows;
}
