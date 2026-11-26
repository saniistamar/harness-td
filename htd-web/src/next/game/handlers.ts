// The burst intake (008 P5.2): the only writers of the game database
// (008 D2). Each burst of SDK row callbacks applies inside ONE TinyBase
// transaction — it opens on the first callback and closes on the microtask
// after the last. The close resolves the stamps (the world tick is final
// once every callback of the burst has run), so the order of rows inside a
// burst does not matter: the world row may land before or after the entity
// rows and the motion segments come out identical.
//
// The derived tables are written in the same transaction: every entity
// upsert queues a motion record finalized at close and writes an enemy's
// spawn-time mirror row at intake, every delete drops the derived rows with
// their entity (and unqueues a pending target the same burst queued), and
// the events append to the ring — their positions are rendered positions
// (008 D6), captured from the segment before it is deleted.
//
// The W8 and R3 gates carry over from the old store: the applied
// subscription batch lands silent (markApplied), and a burst that carries a
// `restarts` change drops its gone-events silently — the restart clear is
// the loss flash's beat, not a kill spray.
//
// A handler that throws marks the burst failed; the close rolls the whole
// transaction back through TinyBase's DoRollback, the burst is dropped,
// counted, and reported through `failedBursts()`. The connection stays.

import type { Store } from "tinybase/store";
import type {
	Beam,
	Enemy,
	Module,
	Projectile,
	WaveModifier,
	WaveState,
	World,
} from "../../module_bindings/types";
import { MOTION, RUST } from "../tokens";
import type { Clock, FrameMs } from "./db/clock";
import { systemClock } from "./db/clock";
import {
	deleteBeam,
	deleteEnemy,
	deleteEnemyMeta,
	deleteModule,
	deleteMotion,
	deleteProjectile,
	type GameStore,
	getEventSeq,
	putBeam,
	putEnemy,
	putEnemyMeta,
	putEvent,
	putModule,
	putMotion,
	putProjectile,
	putWaveState,
	putWorld,
	readEnemy,
	readModule,
	readMotion,
	readWaveState,
	readWorld,
	readWorldTick,
	setEventSeq,
	setLastWorldAtMs,
} from "./db/store";
import { enemyKey, type MotionRow, moduleKey, projectileKey } from "./schema";
import { positionAt } from "./views/motion";

export interface Handlers {
	world(w: World): void;
	waveState(ws: WaveState): void;
	moduleUpserted(m: Module): void;
	moduleDeleted(m: Module): void;
	enemyUpserted(e: Enemy): void;
	enemyDeleted(e: Enemy): void;
	projectileUpserted(p: Projectile): void;
	projectileDeleted(p: Projectile): void;
	beamInserted(b: Beam): void;
	beamDeleted(b: Beam): void;
	/** The subscription (re)applied: the carrying batch lands silent (W8). */
	markApplied(): void;
	/** Bursts dropped to rollback — read by the shell (008 D5). */
	failedBursts(): number;
}

/** The subscribed tables, the keys a fault can be armed on. */
const ROW_TABLES = [
	"worlds",
	"waveStates",
	"modules",
	"enemies",
	"projectiles",
	"beams",
] as const;
export type RowTable = (typeof ROW_TABLES)[number];

/** Test seam (008 D12): arm a table to throw from its handler, rolling the
 *  burst back. Production passes nothing. */
export type HandlerFaults = Partial<Record<RowTable, () => void>>;

interface MotionTarget {
	x: number;
	y: number;
}

interface PendingEvent {
	kind: string;
	/** The actor as a decimal id string: the module for `swapped`, the
	 *  entity for `spawned`/`gone` (u64-safe, the row id cannot be it). */
	id: string;
	/** The actor's archetype: the enemy's `kind`, empty for a module. */
	enemyKind: string;
	x: number;
	y: number;
}

/** A gone awaiting the close: the entity's id with its rendered position. */
interface PendingGone {
	id: string;
	enemyKind: string;
	x: number;
	y: number;
}

interface BurstState {
	/** The apply stamp: resolved at the burst's first callback, shared by
	 *  every derived row it writes — order inside the burst cannot matter. */
	stamp: FrameMs;
	failed: boolean;
	/** W8: an applied subscription batch lands silent. */
	applied: boolean;
	/** R3: a restarts change in the burst clears the field. */
	restartsChanged: boolean;
	restartsBefore: number | null;
	/** 008 P8: the integrity baseline the burst's delta is computed
	 *  against, restored if the burst rolls back. */
	integrityBefore: number | null;
	pendingMotion: Map<string, MotionTarget>;
	pendingGone: PendingGone[];
	pendingEvents: PendingEvent[];
	/** Debut events ride outside the W8 gate: the close appends them even
	 *  on an applied batch (every other row of that batch stays silent). */
	pendingDebut: PendingEvent[];
}

/** R8: one writer, created once — the first Handlers instance on a store
 *  claims it for good. */
const owners = new WeakSet<Store>();

export function createHandlers(
	db: GameStore,
	clock: Clock = systemClock,
	faults?: HandlerFaults,
): Handlers {
	if (owners.has(db.store)) {
		throw new Error("a Handlers instance already owns this store");
	}
	owners.add(db.store);

	let failedBursts = 0;
	/** W8: silent until the first applied batch turns the world live. */
	let live = false;
	let appliedBatch = false;
	/** W10: the archetype debut rides ANY row upsert, outside the W8 gate —
	 *  a reload into a live game still announces the session's first shield
	 *  (the old client keyed it on onEnemyUpserted, app.ts:168-173). Every
	 *  other row of the carrying batch stays silent. */
	let debutEmitted = false;
	/** R3: the last `restarts` value the world row carried. */
	let restartsSeen: number | null = null;
	/** 008 P8 (the leak beat): the last integrity the events ring has
	 *  reported; the close stamps each burst's delta onto its events. */
	let integritySeen: number | null = null;
	let burst: BurstState | null = null;

	/** Opens the burst if none is open and returns it: every callback of a
	 *  dispatch shares the one open burst (008 D12). */
	const begin = (): BurstState => {
		if (burst === null) {
			db.store.startTransaction();
			burst = {
				stamp: clock.now(),
				failed: false,
				applied: appliedBatch,
				restartsChanged: false,
				restartsBefore: restartsSeen,
				integrityBefore: integritySeen,
				pendingMotion: new Map(),
				pendingGone: [],
				pendingEvents: [],
				pendingDebut: [],
			};
			appliedBatch = false;
			queueMicrotask(close);
		}
		return burst;
	};

	const fail = (): void => {
		if (burst !== null) burst.failed = true;
	};

	const close = (): void => {
		const current = burst;
		burst = null;
		if (current === null) return;
		try {
			// Stamps resolve here: the world tick is final for the burst.
			const tick = readWorldTick(db);
			// The burst's tower-integrity change rides every event it ships
			// (008 P8): the arena's leak beat fires on the delta alone, so the
			// delta must arrive with the burst, not be re-derived later.
			const world = readWorld(db);
			const integrityNow =
				world === null ? current.integrityBefore : world.integrity;
			const integrityDelta =
				current.integrityBefore === null || integrityNow === null
					? 0
					: integrityNow - current.integrityBefore;
			integritySeen = integrityNow ?? current.integrityBefore;
			for (const [key, target] of current.pendingMotion) {
				writeMotionRecord(db, key, target, tick, current.stamp);
			}
			if (!current.applied) {
				const resolvedTick = tick ?? -1;
				// R3: a restarts change drops the gone-events silently.
				if (!current.restartsChanged) {
					for (const gone of current.pendingGone) {
						appendEvent(
							db,
							current,
							{ kind: "gone", ...gone },
							resolvedTick,
							integrityDelta,
						);
					}
				}
				for (const event of current.pendingEvents) {
					appendEvent(db, current, event, resolvedTick, integrityDelta);
				}
			}
			// The debut rides outside the W8 gate: one event, even on an
			// applied batch (008 premortem F2).
			for (const event of current.pendingDebut) {
				appendEvent(db, current, event, tick ?? -1, 0);
			}
		} catch {
			current.failed = true;
		}
		if (current.failed) {
			failedBursts += 1;
			restartsSeen = current.restartsBefore;
			integritySeen = current.integrityBefore;
		}
		db.store.finishTransaction(() => current.failed);
	};

	return {
		world(w: World): void {
			const current = begin();
			try {
				faults?.worlds?.();
				putWorld(db, w);
				setLastWorldAtMs(db, current.stamp);
				const restarts = Number(w.restarts);
				if (restartsSeen !== null && restarts !== restartsSeen) {
					current.restartsChanged = true;
				}
				restartsSeen = restarts;
			} catch {
				fail();
			}
		},

		waveState(ws: WaveState): void {
			begin();
			try {
				faults?.waveStates?.();
				putWaveState(db, ws);
			} catch {
				fail();
			}
		},

		moduleUpserted(m: Module): void {
			const current = begin();
			try {
				faults?.modules?.();
				const prev = readModule(db, m.id);
				const key = moduleKey(m.id);
				putModule(db, m);
				current.pendingMotion.set(key, { x: m.x, y: m.y });
				// W11: a program hot-swap is the one module event.
				if (
					live &&
					!current.applied &&
					prev !== null &&
					prev.programJson !== m.programJson
				) {
					const rec = readMotion(db, key);
					const pos =
						rec !== null ? positionAt(rec, current.stamp) : { x: m.x, y: m.y };
					current.pendingEvents.push({
						kind: "swapped",
						id: m.id.toString(),
						// Modules carry no archetype: the cell stays empty.
						enemyKind: "",
						...pos,
					});
				}
			} catch {
				fail();
			}
		},

		moduleDeleted(m: Module): void {
			const current = begin();
			try {
				faults?.modules?.();
				deleteModule(db, m.id);
				const key = moduleKey(m.id);
				deleteMotion(db, key);
				// A delete in the same burst unqueues the pending target: the
				// close must not resurrect the row the burst deleted.
				current.pendingMotion.delete(key);
			} catch {
				fail();
			}
		},

		enemyUpserted(e: Enemy): void {
			const current = begin();
			try {
				faults?.enemies?.();
				const isNew = readEnemy(db, e.id) === null;
				putEnemy(db, e);
				const key = enemyKey(e.id);
				current.pendingMotion.set(key, { x: e.x, y: e.y });
				// The session's first shield spawn latches the debut and rides
				// outside the W8 gate — applied batches included.
				const isShieldDebut = isNew && e.kind === "shield" && !debutEmitted;
				if (isShieldDebut) {
					debutEmitted = true;
				}
				// The spawn-time mirror rides the first insert's transaction:
				// the price, wave, and boundary modifier as they stood at
				// intake, and never rewritten after (006 D2/P3).
				if (isNew) {
					const modifier = readWaveState(db)?.modifier ?? NEUTRAL_MODIFIER;
					putEnemyMeta(db, key, {
						maxHp: maxHpAtIntake(e, modifier.hpMult),
						spawnWave: e.spawnWave,
						spawnModifier: modifier,
					});
				}
				if ((live && !current.applied && isNew) || isShieldDebut) {
					const spawned = {
						kind: "spawned",
						id: e.id.toString(),
						enemyKind: e.kind,
						x: e.x,
						y: e.y,
					};
					if (live && !current.applied) {
						current.pendingEvents.push(spawned);
					} else {
						current.pendingDebut.push(spawned);
					}
				}
			} catch {
				fail();
			}
		},

		enemyDeleted(e: Enemy): void {
			const current = begin();
			try {
				faults?.enemies?.();
				const key = enemyKey(e.id);
				const rec = readMotion(db, key);
				// The event's position is the RENDERED position (008 D6),
				// captured while the segment still exists.
				const pos =
					rec !== null ? positionAt(rec, current.stamp) : { x: e.x, y: e.y };
				deleteEnemy(db, e.id);
				deleteMotion(db, key);
				deleteEnemyMeta(db, key);
				// The same-burst rule: the close must not resurrect a row the
				// burst deleted.
				current.pendingMotion.delete(key);
				if (live && !current.applied) {
					current.pendingGone.push({
						id: e.id.toString(),
						enemyKind: e.kind,
						...pos,
					});
				}
			} catch {
				fail();
			}
		},

		projectileUpserted(p: Projectile): void {
			const current = begin();
			try {
				faults?.projectiles?.();
				putProjectile(db, p);
				current.pendingMotion.set(projectileKey(p.id), { x: p.x, y: p.y });
			} catch {
				fail();
			}
		},

		projectileDeleted(p: Projectile): void {
			const current = begin();
			try {
				faults?.projectiles?.();
				deleteProjectile(db, p.id);
				const key = projectileKey(p.id);
				deleteMotion(db, key);
				current.pendingMotion.delete(key);
			} catch {
				fail();
			}
		},

		beamInserted(b: Beam): void {
			begin();
			try {
				faults?.beams?.();
				putBeam(db, b);
			} catch {
				fail();
			}
		},

		beamDeleted(b: Beam): void {
			begin();
			try {
				faults?.beams?.();
				deleteBeam(db, b.id);
			} catch {
				fail();
			}
		},

		markApplied(): void {
			live = true;
			appliedBatch = true;
			// Rows share the applied dispatch: an open burst (or the next one,
			// when onApplied fires first) carries the silence.
			if (burst !== null) {
				burst.applied = true;
				appliedBatch = false;
			}
			queueMicrotask(() => {
				appliedBatch = false;
			});
		},

		failedBursts(): number {
			return failedBursts;
		},
	};
}

/** The one persistent motion record per entity (008 D6). The segment runs
 *  from the previous target to the new one, scheduled on the frame clock:
 *  it starts when the previous one ends, or on the apply stamp if the
 *  previous ended earlier — that is a hold, and this segment's duration
 *  then shortens by the slew token to recover part of it. Duration is the
 *  server-measured span between the two sample ticks. The replay guard
 *  skips on the TICK, not the position: a replayed row keeps its target,
 *  while a fresh stationary sample proceeds and writes a same-position
 *  segment, so `sample1` tracks the newest sample. The tail seeds from the
 *  position rendered at the apply stamp, so a row arriving while the
 *  previous segment's tail is still playing keeps the render continuous at
 *  the apply instant — a new target never pops. */
function writeMotionRecord(
	db: GameStore,
	key: string,
	target: MotionTarget,
	tick: number | null,
	applyMs: FrameMs,
): void {
	const prev = readMotion(db, key);
	if (prev !== null && (tick === null || tick <= prev.sample1)) {
		return;
	}
	const sample0 = prev !== null ? prev.sample1 : (tick ?? 0);
	const sample1 = tick ?? sample0;
	const serverDurMs = Math.max(0, sample1 - sample0) * MOTION.tickMs;
	const slewMs = prev?.hold ? MOTION.slewMs : 0;
	const durationMs = Math.max(0, serverDurMs - slewMs);
	const startMs = prev !== null ? Math.max(prev.endMs, applyMs) : applyMs;
	const startX = prev !== null ? prev.targetX : target.x;
	const startY = prev !== null ? prev.targetY : target.y;
	const prevStart = prev !== null ? positionAt(prev, applyMs) : null;
	const row: MotionRow = {
		startX,
		startY,
		targetX: target.x,
		targetY: target.y,
		sample0,
		sample1,
		startMs,
		endMs: startMs + durationMs,
		hold: prev !== null && applyMs > prev.endMs,
		prevStartX: prevStart?.x ?? startX,
		prevStartY: prevStart?.y ?? startY,
		prevStartMs: prev !== null ? applyMs : startMs,
	};
	putMotion(db, key, row);
}

/** Append one ring entry; the cap is enforced at write by the store. Every
 *  event of a burst carries the burst's integrity delta (008 P8). */
function appendEvent(
	db: GameStore,
	current: BurstState,
	event: PendingEvent,
	tick: number,
	integrityDelta: number,
): void {
	const seq = getEventSeq(db) + 1;
	setEventSeq(db, seq);
	putEvent(db, {
		seq,
		kind: event.kind,
		id: event.id,
		enemyKind: event.enemyKind,
		x: event.x,
		y: event.y,
		tick,
		at: current.stamp,
		integrityDelta,
	});
}

/** The boundary roll as it stands before any waveStates row has landed:
 *  neutral — pre-roll spawns never invent a roll (006 D2). */
const NEUTRAL_MODIFIER: WaveModifier = {
	event: { tag: "None" },
	spawnIntervalMult: 1,
	hpMult: 1,
	speedMult: 1,
	mixShift: [0, 0, 0],
	elites: false,
};

/** The archetype HP multipliers, the mirror of world.rs's spawn-pricing
 *  table (W7). The row's `hp` stays authoritative for damage; this prices
 *  the bar the renderer arcs against. */
const HP_MULT: Record<string, number> = {
	chaser: 1,
	swarm: 0.5,
	tank: 3,
	shield: 8,
};

/** The spawn-time max HP (W7, 006 D2/P3): base × waveScale^(spawnWave−1) ×
 *  archetype mult × the intake modifier's hpMult. An elite's own roll is
 *  per-enemy and nowhere derivable, so it prices at the greater of the
 *  formula and the hp the row arrives with. Exported for the perf seed
 *  (008 P8.4), which prices synthetic rows through the same table. */
export function maxHpAtIntake(e: Enemy, modifierHpMult: number): number {
	const wave = Math.max(1, e.spawnWave || 1);
	const base =
		RUST.baseEnemyHp *
		RUST.waveScale ** (wave - 1) *
		(HP_MULT[e.kind] ?? 1) *
		modifierHpMult;
	return e.elite ? Math.max(base, e.hp) : base;
}
