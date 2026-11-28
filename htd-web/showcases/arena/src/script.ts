// The arena showcase's scripted battle (019 P8.3). The script stands in
// for the connection and the wave AI: it seeds a run through the
// handlers' apply path (the one writer, R8) and then advances one sim
// tick per interval, delivering a wave built from the data home's squads
// over slot cooldowns. Deterministic: fixed golden-angle bearings
// rotated by the plan's nonce, no random draws — the same beats every
// load. Dev-only; the production bundle never ships this module.
//
// The beats, on the first cycle: the wave boundary (budget and slots
// from the anchors), the trickle (one spawn per tick at the base
// cadence), the pair (two squads land on one tick — the delayed spawn
// shifts its slot's clock), the counter wall (shield-wall squads walking
// in formation — the legibility gate: glyph and formation read before
// engagement), the leaks, the core death with the re-plan (the field
// clears in one burst, health refills, every slot is ready, fresh
// bearings), and the wave clear with the split. The cycle loops on the
// next wave, endless like the run.

import { Identity, Timestamp } from "spacetimedb";
import enemiesStats from "../../../../data/game/enemies.json";
import squadsJson from "../../../../data/game/squads.json";
import wavesJson from "../../../../data/game/waves.json";
import { EXAMPLES } from "../../../src/editor/programs";
import { enemyRecord, hitboxRadius } from "../../../src/game/enemies";
import { selectTarget } from "../../../src/game/projections/frame";
import type {
	Beam,
	Enemy,
	FeedRow,
	Run,
	Tower,
	WaveSplit,
	WaveState,
	World,
} from "../../../src/module_bindings/types";
import { borrowGameDb } from "../../../src/shell/db";
import { ARENA, RUST, FX as Tokens } from "../../../src/tokens";

/** The authored stats the client record keeps out of the draw shape —
 *  the leak damage and the flat bounty (019 D3) read straight from the
 *  data home. */
interface EnemyStats {
	readonly id: string;
	readonly leak: number;
	readonly bounty: number;
}
const STATS = enemiesStats as ReadonlyArray<EnemyStats>;
const statOf = (kind: string): EnemyStats => {
	const stat = STATS.find((s) => s.id === kind);
	if (stat === undefined) return { id: kind, leak: 5, bounty: 1 };
	return stat;
};

// ---- the data home ----

interface SquadMember {
	readonly enemy: string;
	readonly x: number;
	readonly y: number;
	readonly delay: number;
}
interface SquadRecord {
	readonly id: string;
	readonly name: string;
	readonly cost: number;
	readonly score: number;
	readonly members: ReadonlyArray<SquadMember>;
}
const SQUADS = squadsJson as ReadonlyArray<SquadRecord>;

interface WaveAnchor {
	readonly wave: number;
	readonly budget: number;
	readonly slots: number;
}
const ANCHORS = wavesJson.anchors as ReadonlyArray<WaveAnchor>;
const COOLDOWN_TICKS = wavesJson.cooldownTicks;

/** D4's piecewise-linear budget between the anchors, +12 per wave past
 *  the last anchor; the slots hold at the last anchor's count. */
const budgetOf = (wave: number): number => {
	const last = ANCHORS[ANCHORS.length - 1]!;
	if (wave >= last.wave) return last.budget + 12 * (wave - last.wave);
	for (let i = 1; i < ANCHORS.length; i += 1) {
		const a = ANCHORS[i - 1]!;
		const b = ANCHORS[i]!;
		if (wave <= b.wave) {
			const t = (wave - a.wave) / (b.wave - a.wave);
			return Math.round(a.budget + (b.budget - a.budget) * t);
		}
	}
	return last.budget;
};
const slotsOf = (wave: number): number => {
	const last = ANCHORS[ANCHORS.length - 1]!;
	if (wave >= last.wave) return last.slots;
	for (let i = 1; i < ANCHORS.length; i += 1) {
		const b = ANCHORS[i]!;
		if (wave <= b.wave) return b.slots;
	}
	return last.slots;
};

// ---- scripted constants ----

const IDENTITY = Identity.zero();
const TICK_MS = RUST.tickMs;
/** Showcase closing speeds (world units per second) — authored for the
 *  read, not the sim's multipliers. */
const SPEEDS: Record<string, number> = {
	chaser: 90,
	swarm: 85,
	tank: 55,
	shield: 60,
};
const TOWER_COUNT = 4;
/** The scripted towers stand on the placement rim — towers clamp to
 *  `ARENA_RADIUS - ARENA_PAD` in the sim (geom.rs). */
const TOWER_RADIUS = ARENA.radius - ARENA.pad;
const TOWER_MODES = ["strongest", "advanced", "nearest", "nearest"];
const SPAWN_RADIUS = ARENA.radius - ARENA.margin;
const GOLDEN = 2.399963229728653;
const BEAM_DMG = 6;

// ---- row builders ----

const towerAt = (id: number, angle: number): Tower => ({
	id,
	identity: IDENTITY,
	owner: 1,
	placedCost: 10,
	kills: 0,
	damage: 0,
	x: Math.cos(angle) * TOWER_RADIUS,
	y: Math.sin(angle) * TOWER_RADIUS,
	heading: (angle * 180) / Math.PI,
	targetMode: TOWER_MODES[(id - 1) % TOWER_MODES.length]!,
	programJson: JSON.stringify(EXAMPLES.sweeper),
	pendingJson: "",
	frameNode: "",
	frameKey: "",
	frameTicks: 0,
	frameDeg: 0,
	frameT: 0,
	frameCond: false,
	frameWeapon: "",
	frameMode: "",
	frameTx: 0,
	frameTy: 0,
	frameDigest: "",
	frameOccupied: 0,
	decision: 0,
	restarting: false,
	latch: "",
	currentNode: "",
});

const feed = (
	id: bigint,
	tick: number,
	kind: string,
	text: string,
): FeedRow => ({
	id,
	identity: IDENTITY,
	tick: BigInt(Math.round(tick)),
	kind,
	actor: 0,
	text,
	details: "",
});

// ---- the plan (the showcase's stand-in for the wave AI, 019 D1) ----

/** The multiset the plan buys: repeatedly the highest-score squad that
 *  still fits the remaining budget (ties by the pool's order). */
const chooseSquads = (budget: number): ReadonlyArray<SquadRecord> => {
	const chosen: SquadRecord[] = [];
	let remaining = budget;
	while (remaining > 0) {
		let best: SquadRecord | null = null;
		for (const q of SQUADS) {
			if (q.cost > remaining) continue;
			if (best === null || q.score > best.score) best = q;
		}
		if (best === null) break;
		chosen.push(best);
		remaining -= best.cost;
	}
	return chosen;
};

interface Fire {
	readonly slot: number;
	readonly squad: SquadRecord;
	tick: number;
	/** D1's pair: this spawn was delayed onto the previous spawn's tick,
	 *  and the delay shifted its slot's clock. */
	pair: boolean;
}

/** The delivery schedule: slot s first becomes ready at ⌊s·X/S⌋ after
 *  the boundary and refills every X; the lane fires at most one spawn
 *  per tick. The pair is staged at the first shield-wall: the next
 *  spawn delays onto that tick — the emergent pairing, staged where the
 *  legibility gate reads it. */
const schedule = (
	slots: number,
	chosen: ReadonlyArray<SquadRecord>,
): Fire[] => {
	const nextReady = Array.from({ length: slots }, (_, s) =>
		Math.floor((s * COOLDOWN_TICKS) / slots),
	);
	// Cheapest-first delivery order (D1's order), ties by pool order.
	const order = [...chosen].sort(
		(a, b) => a.cost - b.cost || SQUADS.indexOf(a) - SQUADS.indexOf(b),
	);
	const fires: Fire[] = [];
	let t = 0;
	for (const squad of order) {
		let slot = 0;
		let best = Number.POSITIVE_INFINITY;
		for (let s = 0; s < slots; s += 1) {
			if (nextReady[s]! < best) {
				best = nextReady[s]!;
				slot = s;
			}
		}
		t = Math.max(t, nextReady[slot]!);
		fires.push({ slot, squad, tick: t, pair: false });
		nextReady[slot] = t + COOLDOWN_TICKS;
	}
	const wall = fires.findIndex((f) => f.squad.id === "shield-wall");
	const next = wall >= 0 ? fires[wall + 1] : undefined;
	if (wall >= 0 && next !== undefined) {
		const delay = next.tick - fires[wall]!.tick;
		if (delay > 0) {
			next.tick = fires[wall]!.tick;
			next.pair = true;
			for (const f of fires) {
				if (f !== next && f.slot === next.slot && f.tick > next.tick) {
					f.tick += 1;
				}
			}
		}
	}
	return fires;
};

// ---- the live field ----

interface FieldMember {
	row: Enemy;
	readonly leak: number;
	readonly speed: number;
	hits: number;
}

/** One wave attempt. `nonce` rotates the bearings — the death's fresh
 *  plan is a new Cycle of the same wave with nonce + 1. */
class Cycle {
	readonly wave: number;
	readonly nonce: number;
	readonly budget: number;
	readonly slots: number;
	readonly fires: ReadonlyArray<Fire>;
	readonly members = new Map<string, FieldMember>();
	/** Members waiting on their squad's authored delay (whole ticks). */
	readonly pending: Array<{
		readonly member: SquadMember;
		readonly bearing: number;
		at: number;
	}> = [];
	nextId = 1;
	fired = 0;

	constructor(wave: number, nonce: number) {
		this.wave = wave;
		this.nonce = nonce;
		this.budget = budgetOf(wave);
		this.slots = slotsOf(wave);
		this.fires = schedule(this.slots, chooseSquads(this.budget));
	}

	/** Each slot's next ready tick, wave-relative — the public mark the
	 *  wave row carries ("when a spawn can happen, never what"). */
	slotMarks(boundaryTick: number, nowTick: number): number[] {
		const marks: number[] = [];
		for (let s = 0; s < this.slots; s += 1) {
			let next = 0;
			for (const fire of this.fires) {
				if (fire.slot !== s || fire.tick <= nowTick - boundaryTick) continue;
				next = fire.tick;
				break;
			}
			marks.push(next);
		}
		return marks;
	}

	/** Deliver every squad scheduled to fire by `now` (cycle-relative
	 *  ticks — the plan's ticks are wave-relative, the boundary is zero). */
	deliverDue(
		now: number,
		apply: (member: FieldMember, pair: boolean) => void,
	): void {
		while (
			this.fired < this.fires.length &&
			this.fires[this.fired]!.tick <= now
		) {
			const fire = this.fires[this.fired]!;
			this.fired += 1;
			const bearing = (this.fired * GOLDEN + this.nonce * 0.9) % (Math.PI * 2);
			this.place(fire.squad, bearing, fire.tick, fire.pair, apply);
		}
		// The squads' delayed members land on their authored delay — one
		// member per entry, the delay already spent.
		for (let i = this.pending.length - 1; i >= 0; i -= 1) {
			const p = this.pending[i]!;
			if (p.at > now) continue;
			this.pending.splice(i, 1);
			apply(this.spawnOne(p.member, p.bearing), false);
		}
	}

	/** Place one squad on its bearing: the formation's authored offsets
	 *  read with the approach inward and the lead in front; members with
	 *  an authored delay land that many ticks later. */
	private place(
		squad: SquadRecord,
		bearing: number,
		nowTick: number,
		pair: boolean,
		apply: (member: FieldMember, pair: boolean) => void,
	): void {
		const inward = { x: -Math.cos(bearing), y: -Math.sin(bearing) };
		const lateral = { x: -inward.y, y: inward.x };
		const rimX = Math.cos(bearing) * SPAWN_RADIUS;
		const rimY = Math.sin(bearing) * SPAWN_RADIUS;
		const cx =
			squad.members.reduce((a, m) => a + m.x, 0) / squad.members.length;
		const cy =
			squad.members.reduce((a, m) => a + m.y, 0) / squad.members.length;
		for (const member of squad.members) {
			const depth = member.y - cy;
			const side = member.x - cx;
			const wait = Math.ceil(member.delay);
			if (wait > 0) {
				this.pending.push({
					member,
					bearing,
					at: nowTick + wait,
				});
				continue;
			}
			apply(
				this.memberAt(
					member,
					{ x: rimX, y: rimY },
					inward,
					lateral,
					depth,
					side,
				),
				pair,
			);
		}
	}

	/** Build one live member at its formation offset. */
	private memberAt(
		member: SquadMember,
		rim: { x: number; y: number },
		inward: { x: number; y: number },
		lateral: { x: number; y: number },
		depth: number,
		side: number,
	): FieldMember {
		const record = enemyRecord(member.enemy);
		const speed = SPEEDS[member.enemy] ?? 60;
		const field: FieldMember = {
			row: {
				id: BigInt(this.nextId),
				identity: IDENTITY,
				kind: member.enemy,
				spawnWave: this.wave,
				x: rim.x + inward.x * -depth + lateral.x * side,
				y: rim.y + inward.y * -depth + lateral.y * side,
				hp: record.hp,
				r: hitboxRadius(record.hitbox),
				speed,
				elite: false,
				boss: undefined,
			},
			leak: statOf(member.enemy).leak,
			speed,
			hits: 0,
		};
		this.nextId += 1;
		return field;
	}

	/** Spawn one delayed member at its squad's bearing. */
	private spawnOne(member: SquadMember, bearing: number): FieldMember {
		const inward = { x: -Math.cos(bearing), y: -Math.sin(bearing) };
		const lateral = { x: -inward.y, y: inward.x };
		const rim = {
			x: Math.cos(bearing) * SPAWN_RADIUS,
			y: Math.sin(bearing) * SPAWN_RADIUS,
		};
		return this.memberAt(member, rim, inward, lateral, 0, 0);
	}

	/** Walk every live member one cadence step inward. */
	advance(dtSeconds: number): Enemy[] {
		const moved: Enemy[] = [];
		for (const member of this.members.values()) {
			const r = Math.hypot(member.row.x, member.row.y) || 1;
			const d = member.speed * dtSeconds;
			member.row = {
				...member.row,
				x: member.row.x - (member.row.x / r) * d,
				y: member.row.y - (member.row.y / r) * d,
			};
			moved.push(member.row);
		}
		return moved;
	}

	arrived(contact: number): FieldMember[] {
		const out: FieldMember[] = [];
		for (const member of this.members.values()) {
			if (Math.hypot(member.row.x, member.row.y) <= contact) out.push(member);
		}
		return out;
	}

	compositionText(): string {
		const counts = new Map<string, number>();
		for (const fire of this.fires) {
			counts.set(fire.squad.id, (counts.get(fire.squad.id) ?? 0) + 1);
		}
		return [...counts.entries()].map(([id, n]) => `${id} ×${n}`).join(" · ");
	}
}

// ---- the beats ----

const BEATS: ReadonlyArray<{ id: string; label: string }> = [
	{ id: "boundary", label: "wave boundary — the plan is set" },
	{ id: "trickle", label: "the trickle — one spawn per tick" },
	{ id: "pair", label: "the pair — two squads on one tick" },
	{ id: "counter", label: "counter wall — glyph and formation first" },
	{ id: "leak", label: "leaks — the rim takes its toll" },
	{ id: "death", label: "core death — the field clears" },
	{ id: "replan", label: "re-plan — fresh nonce, slots ready" },
	{ id: "clear", label: "clear — the split lands" },
];

declare global {
	interface Window {
		__htdArenaBeat?: string;
		__htdArenaBeats?: Array<{ id: string; label: string; state: string }>;
	}
}

/** The delivery-phase beats rank against each other: a beat never falls
 *  back — the walls' delayed members land after their shields, and the
 *  read must hold the strongest phase the cycle reached. The ranks index
 *  DELIVERY_ID. */
const DELIVERY_ID = ["boundary", "trickle", "pair", "counter"] as const;

const setBeat = (id: string): void => {
	window.__htdArenaBeat = id;
	const states = window.__htdArenaBeats;
	if (states === undefined) return;
	const index = states.findIndex((b) => b.id === id);
	if (index < 0) return;
	for (let i = 0; i < states.length; i += 1) {
		const entry = states[i]!;
		entry.state = i < index ? "done" : i === index ? "live" : "todo";
	}
};

/** Boot the scripted battle: seed the run through the handlers, then
 *  advance one sim tick per interval. Idempotent against an already-
 *  seeded store. */
export const bootScript = (): void => {
	const { db, handlers } = borrowGameDb();
	if (db.store.getRowIds("enemies").length > 0) return;
	window.__htdArenaBeats = BEATS.map((b) => ({ ...b, state: "todo" }));

	let tick = 0;
	let wave = 10;
	let health = RUST.healthMax;
	let kills = 0n;
	let leaks = 0;
	let paid = 0;
	let restarts = 0n;
	let nonce = 0;
	let feedId = 1n;
	let splitId = 1n;
	let cycle: Cycle | null = null;
	let boundary = 0;
	let beatRank = 0;
	/** The beat hold: a landed beat keeps the rail for one second before
	 *  the world moves on — the death, the re-plan and the split are
	 *  beats to read, not flashes. */
	let holdTicks = 0;
	let holdNext: (() => void) | null = null;
	const beams: Array<{ row: Beam; until: number }> = [];
	let beamId = 1n;

	const pushWorld = (): void => {
		handlers.world(
			worldRow(tick, health, {
				wave,
				highestWave: wave,
				kills,
				restarts,
				leaks,
			}),
		);
	};

	function worldRow(t: number, h: number, rest: Partial<World>): World {
		return {
			identity: IDENTITY,
			health: h,
			phase: { tag: "Running" },
			rate: 1,
			nextPlayerId: 1,
			wave,
			highestWave: wave,
			tickNo: BigInt(Math.round(t)),
			nextId: 100000n,
			nextTowerId: TOWER_COUNT + 1,
			lastTickAt: Timestamp.UNIX_EPOCH,
			pauseSkips: 0n,
			restarts,
			kills,
			leaks,
			waveKills: 0,
			oracleDegraded: false,
			runStartTick: 0n,
			runOrdinal: 1n,
			...rest,
		};
	}

	function runRow(): Run {
		return {
			id: 1n,
			identity: IDENTITY,
			runStartTick: 0n,
			restarts,
			roster: 1,
			rate: 1,
		};
	}

	function waveStateRow(): WaveState {
		return {
			identity: IDENTITY,
			modifier: {
				event: { tag: "None" },
				spawnIntervalMult: 1,
				hpMult: 1,
				speedMult: 1,
				mixShift: [0, 0, 0],
				elites: false,
			},
			elitesSpawned: 0,
			boss: false,
			budget: cycle?.budget ?? 0,
			slots: cycle?.slots ?? 0,
			slotReady: cycle?.slotMarks(boundary, tick - boundary) ?? [],
		};
	}

	function startCycle(nextWave: number, nextNonce: number): void {
		wave = nextWave;
		nonce = nextNonce;
		cycle = new Cycle(wave, nonce);
		boundary = tick;
		beatRank = 0;
		health = RUST.healthMax;
		paid = 0;
		handlers.waveState(waveStateRow());
		pushWorld();
		setBeat("boundary");
	}

	// The boot burst lands silent; the script's own first burst must queue
	// behind markApplied's silence-clear microtask (the perf seed's rule).
	handlers.markApplied();
	queueMicrotask(() => {
		handlers.world(worldRow(tick, health, {}));
		handlers.runUpserted(runRow());
		for (let i = 0; i < TOWER_COUNT; i += 1) {
			handlers.towerUpserted(towerAt(i + 1, (i / TOWER_COUNT) * Math.PI * 2));
		}
		startCycle(wave, nonce + 1);
		window.setInterval(step, TICK_MS);
	});

	// The sim writes the world row every simulated tick (D5: the tick
	// counter advances only on simulated ticks) — the burst's world row is
	// also what resolves the motion records' sample ticks, so the walk
	// plays and the arrivals read.
	function step(): void {
		if (cycle === null) return;
		tick += 1;
		pushWorld();
		if (holdTicks > 0) {
			holdTicks -= 1;
			if (holdTicks === 0 && holdNext !== null) {
				const next = holdNext;
				holdNext = null;
				next();
			}
			return;
		}
		const c = cycle;
		const now = tick - boundary;

		// Deliveries due this tick (the trickle, the pair, the wall).
		const landed: FieldMember[] = [];
		let pairLanded = false;
		let wallLanded = false;
		c.deliverDue(now, (member, pair) => {
			landed.push(member);
			pairLanded = pairLanded || pair;
			wallLanded = wallLanded || member.row.kind === "shield";
		});
		if (landed.length > 0) {
			for (const member of landed) {
				c.members.set(member.row.id.toString(), member);
				handlers.enemyUpserted(member.row);
			}
			handlers.waveState(waveStateRow());
			pushWorld();
			// The delivery phase never falls back: the walls' delayed
			// members land after their shields, and the strongest reached
			// phase holds the read.
			const want = wallLanded ? 3 : pairLanded ? 2 : 1;
			if (want > beatRank) {
				beatRank = want;
				setBeat(DELIVERY_ID[want]!);
			}
		}

		// The field walks in; the motion records play the segments.
		for (const row of c.advance(TICK_MS / 1000)) {
			handlers.enemyUpserted(row);
		}

		// Beams expire.
		for (let i = beams.length - 1; i >= 0; i -= 1) {
			const b = beams[i]!;
			if (b.until > tick) continue;
			handlers.beamDeleted(b.row);
			beams.splice(i, 1);
		}

		// The towers fire on their cadence. The scripted lethality answers
		// the beat: the first attempt is a beam-only program — soft bodies
		// die, the wall's mass and the shield's arc soak it (the counter
		// reads, the core dies). Every re-planned attempt answers hard:
		// everything but the shield dies, the shields still leak, and the
		// core holds to the clear.
		const antiWall = restarts > 0n;
		const dmg = antiWall ? 12 : BEAM_DMG;
		if (tick % (antiWall ? 1 : 3) === 0 && c.members.size > 0) {
			let killed = 0;
			for (let i = 0; i < TOWER_COUNT; i += 1) {
				const m = towerAt(i + 1, (i / TOWER_COUNT) * Math.PI * 2);
				const rows = [...c.members.values()].map((x) => x.row);
				const target = selectTarget(m.targetMode, rows, m.x, m.y);
				if (target === null || target.kind === "shield") continue;
				const member = c.members.get(target.id.toString());
				if (member === undefined) continue;
				const record = enemyRecord(target.kind);
				member.hits += 1;
				// The shot always draws: a beam whose far end is the target.
				const shot: Beam = {
					id: beamId,
					identity: IDENTITY,
					x1: m.x,
					y1: m.y,
					x2: target.x,
					y2: target.y,
					ttl: 10,
				};
				beamId += 1n;
				handlers.beamInserted(shot);
				beams.push({ row: shot, until: tick + 10 });
				// Damage only lowers the row (019 P6.1); the price holds.
				member.row = {
					...member.row,
					hp: Math.max(0, member.row.hp - dmg),
				};
				const soft = record.hp <= 3;
				if (member.row.hp <= 0 && (antiWall || soft)) {
					handlers.enemyDeleted(target);
					c.members.delete(target.id.toString());
					killed += 1;
					kills += 1n;
					paid += statOf(target.kind).bounty / 2;
				} else {
					handlers.enemyUpserted(member.row);
				}
			}
			if (killed > 0) pushWorld();
		}

		// The leaks: members at the rim contact drain the core.
		const arrived = c.arrived(Tokens.leak.contact);
		if (arrived.length > 0) {
			let drained = 0;
			for (const member of arrived) {
				handlers.enemyDeleted(member.row);
				c.members.delete(member.row.id.toString());
				drained += member.leak;
				leaks += 1;
			}
			health = Math.max(0, health - drained);
			pushWorld();
			setBeat(health <= 0 ? "death" : "leak");
			handlers.feedInserted(
				feed(
					feedId,
					tick,
					"leak",
					`${arrived.length} hostile${arrived.length === 1 ? "" : "s"} reached the rim · the core takes ${drained}`,
				),
			);
			feedId += 1n;
		}

		// The core death: health spent — the field clears in one burst
		// (a restarts change drops the gone-events, R3), health refills,
		// every slot is ready, and the wave re-plans with a fresh nonce.
		if (health <= 0) {
			handlers.feedInserted(
				feed(
					feedId,
					tick,
					"core_death",
					"core died · health depleted — the wave restarts, the clock keeps running",
				),
			);
			feedId += 1n;
			restarts += 1n;
			for (const member of c.members.values()) {
				handlers.enemyDeleted(member.row);
			}
			for (const b of beams) handlers.beamDeleted(b.row);
			beams.length = 0;
			c.members.clear();
			c.pending.length = 0;
			pushWorld();
			setBeat("replan");
			handlers.feedInserted(
				feed(
					feedId,
					tick,
					"wave_restart",
					`wave ${c.wave} re-planned · nonce fresh · slots all ready · ${Math.max(0, Math.round(c.budget / 2 - paid))} bounty remains`,
				),
			);
			feedId += 1n;
			holdTicks = 20;
			holdNext = () => startCycle(wave, nonce + 1);
			return;
		}

		// The clear: every planned spawn fired, every member arrived or was
		// killed, and the field is empty. The split lands; the run moves on.
		if (
			c.fired >= c.fires.length &&
			c.members.size === 0 &&
			c.pending.length === 0 &&
			now > COOLDOWN_TICKS
		) {
			const split: WaveSplit = {
				id: splitId,
				identity: IDENTITY,
				run: 1n,
				wave,
				clearTick: BigInt(tick),
				restarts,
			};
			splitId += 1n;
			handlers.waveSplitInserted(split);
			handlers.feedInserted(
				feed(
					feedId,
					tick,
					"wave_clear",
					`wave ${wave} cleared · tick ${tick} · ${c.compositionText()} · restarts ${restarts}`,
				),
			);
			feedId += 1n;
			setBeat("clear");
			holdTicks = 20;
			holdNext = () => startCycle(wave + 1, nonce + 1);
		}
	}
};
