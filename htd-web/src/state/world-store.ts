// The world as the renderer sees it: row caches for every public table,
// per-entity interpolation state (prev→cur over the real server tick span),
// transient effects (kill bursts, spawn pulses), and the mirrors the client
// computes for display (target selection, max HP). Placement/movement
// authority is the server: positions here are ROW VALUES, never client intent.
//
// W8 application-mode gating: while a subscription batch is applying (first
// connect and every reconnect), inserts and deletes land SILENTLY — no spawn
// pulses mid-field, no kill-burst sprays from a resumed delete batch. Bursts
// and pulses are only for live-tick events.
//
// R3 restart gate: a wave restart (depleted tower) or a reset clears the
// field inside ONE transaction — the world row whose `restarts` changed plus
// every enemy delete. Table callbacks fire in the server's serialization
// order, so the world row may land before or after the deletes; deletes
// therefore buffer until the transaction's callbacks drain (one microtask)
// and a batch that carried a restarts change drops its buffer silently. The
// loss flash + "wave lost" banner carry that beat; the kill burst stays a
// kill mark, never a clear mark.

import type {
	Beam,
	Enemy,
	Module,
	Projectile,
	WaveModifier,
	WaveState,
	World,
} from "../module_bindings/types";
import { ARENA, HP_MULT, MOTION, RUST } from "../tokens";

/** The untouched boundary roll (boot wave 1, resets, and any wave the
 *  client never saw roll) — no event, no multipliers, no elites. */
const NEUTRAL_MODIFIER: WaveModifier = {
	event: { tag: "None" },
	spawnIntervalMult: 1,
	hpMult: 1,
	speedMult: 1,
	mixShift: [0, 0, 0],
	elites: false,
};

export interface Interp {
	prevX: number;
	prevY: number;
	curX: number;
	curY: number;
	/** performance.now() of the row that set curX/curY. */
	stamp: number;
	/** Server ticks the prev→cur pair spans (W9): a dropped update batch
	 *  spans several ticks, so motion plays at its real speed, not 2×. */
	spanTicks: number;
	/** The server's tick_no when cur was sampled (-1 before the world row). */
	serverTick: number;
}

export interface EnemyView extends Interp {
	row: Enemy;
}

export interface ProjectileView extends Interp {
	row: Projectile;
}

export interface ModuleView extends Interp {
	row: Module;
	/** performance.now() of the last program hot-swap on this module (W11):
	 *  the target dash flashes briefly on swap. */
	swappedAt: number | null;
}

export interface BeamView {
	row: Beam;
	/** performance.now() of the row — drives the fade. */
	stamp: number;
}

export interface Burst {
	x: number;
	y: number;
	stamp: number;
}

export interface EffectEvents {
	/** An enemy row was deleted (died or leaked) — the renderer draws its burst. */
	onEnemyGone?(e: Enemy): void;
	/** An enemy row appeared — the renderer pulses the spawn rim. */
	onEnemySpawned?(e: Enemy): void;
}

export class WorldStore {
	world: World | null = null;
	waveState: WaveState | null = null;

	readonly enemies = new Map<bigint, EnemyView>();
	readonly projectiles = new Map<bigint, ProjectileView>();
	readonly beams = new Map<string, BeamView>();
	readonly modules = new Map<number, ModuleView>();

	/** Newest-first transient kill bursts (renderer drains aged ones). */
	bursts: Burst[] = [];
	/** Spawn pulses at the rim, newest-first. */
	spawnPulses: Burst[] = [];

	/** W8: false while a subscription batch applies — effects stay silent. */
	live = false;
	/** W8: true for the dispatch that carried `setLive(true)` (the applied
	 *  subscription batch) — its deletes land silently, per the W8 contract. */
	private applyBatch = false;
	/** The server's tick counter at the last intake (W9 span stamps). */
	private serverTick: number | null = null;
	/** R3: the last `restarts` value the world row carried. Any change (the
	 *  restart's increment or a reset's return to 0) marks a field clear. */
	private restartSeen = 0;
	/** R3: a restarts change arrived in the dispatch being finalized. */
	private clearInBatch = false;
	/** R3: deletes buffered for the batch decision (transaction-local). */
	private pendingGone: Enemy[] = [];
	private finalizeScheduled = false;
	/** 006 D2: per-wave boundary rolls seen since connect — max-HP pricing
	 *  needs the modifier of the wave an enemy SPAWNED in, and wave_states
	 *  is one live row (the current wave only). The modifier pairs with the
	 *  wave number at dispatch end (see setWaveState): the world row that
	 *  carries the new wave number may arrive before or after this one. */
	private readonly modifierByWave = new Map<number, WaveModifier>();
	private lastModifier: WaveModifier | null = null;
	private pendingModifier: WaveModifier | null = null;
	/** 006 P3: the elite's stats roll at spawn, so its true max HP is on the
	 *  row (it arrives full) and nowhere derivable — capture first sight. */
	private readonly firstHp = new Map<bigint, number>();

	private events: EffectEvents;
	/** Wall-clock clock — injectable for tests. */
	private now: () => number;

	constructor(
		events: EffectEvents = {},
		now: () => number = () => performance.now(),
	) {
		this.events = events;
		this.now = now;
	}

	// ---- row intake (subscription callbacks) ----

	setWorld(w: World): void {
		this.world = w;
		// W9: the world row's tick_no is the server's own stamp — the span
		// source for interpolation over real dropped-update gaps.
		this.serverTick = Number(w.tickNo);
		// R3: any `restarts` change in a transaction marks its deletes as a
		// field clear (the restart's increment, or a reset returning to 0).
		const restarts = Number(w.restarts);
		if (restarts !== this.restartSeen) {
			this.restartSeen = restarts;
			this.clearInBatch = true;
			this.scheduleFinalize();
		}
	}

	setWaveState(ws: WaveState): void {
		const prev = this.lastModifier;
		this.waveState = ws;
		this.lastModifier = ws.modifier;
		// The first arrival after a join IS the current wave's roll (the one
		// live row carries it), and a modifier whose values changed is a
		// boundary roll. Either way it pairs with the wave number at dispatch
		// end — both rows of the tick are in by then, whichever order the
		// callbacks ran in.
		if (prev === null || !sameModifier(prev, ws.modifier)) {
			this.pendingModifier = ws.modifier;
			queueMicrotask(() => {
				if (!this.pendingModifier) return;
				const wave = this.world ? Number(this.world.wave) : 1;
				this.modifierByWave.set(Math.max(1, wave), this.pendingModifier);
				this.pendingModifier = null;
			});
		}
	}

	/** W8: subscription applied — live-tick effects turn back on. The batch
	 *  that delivered the fresh rows lands silently (its deletes too, even
	 *  though the applied event fires before the row callbacks dispatch). */
	setLive(live: boolean): void {
		this.live = live;
		if (live) {
			this.applyBatch = true;
			queueMicrotask(() => {
				this.applyBatch = false;
			});
		}
	}

	/** W9 span for a re-sample of a row last stamped at `prevTick`: how many
	 *  server ticks actually passed between the two states (≥ 1). */
	private spanSince(prevTick: number): number {
		if (prevTick < 0 || this.serverTick === null) return 1;
		return Math.max(1, this.serverTick - prevTick);
	}

	enemyUpserted(e: Enemy): void {
		const existing = this.enemies.get(e.id);
		const t = this.now();
		if (existing) {
			existing.prevX = existing.curX;
			existing.prevY = existing.curY;
			existing.curX = e.x;
			existing.curY = e.y;
			existing.stamp = t;
			existing.spanTicks = this.spanSince(existing.serverTick);
			existing.serverTick = this.serverTick ?? -1;
			existing.row = e;
		} else {
			this.enemies.set(e.id, {
				prevX: e.x,
				prevY: e.y,
				curX: e.x,
				curY: e.y,
				stamp: t,
				spanTicks: 1,
				serverTick: this.serverTick ?? -1,
				row: e,
			});
			// 006 P3: elite stats roll at spawn — the row arrives at full HP,
			// which IS its max. Capture before any damage lands.
			this.firstHp.set(e.id, e.hp);
			if (this.live && !this.applyBatch) {
				this.spawnPulses.push({ x: e.x, y: e.y, stamp: t });
				this.events.onEnemySpawned?.(e);
			}
		}
	}

	enemyDeleted(e: Enemy): void {
		this.enemies.delete(e.id);
		this.firstHp.delete(e.id);
		// W8: the applied subscription batch lands silently. R3: a live-tick
		// delete buffers until its transaction's callbacks drain — a batch that
		// carried a restarts change (the restart/reset clear) drops silently,
		// whichever order the world row and the deletes fired in.
		if (!this.live || this.applyBatch) return;
		this.pendingGone.push(e);
		this.scheduleFinalize();
	}

	/** R3: one decision per transaction dispatch — after its last callback. */
	private scheduleFinalize(): void {
		if (this.finalizeScheduled) return;
		this.finalizeScheduled = true;
		queueMicrotask(() => {
			this.finalizeScheduled = false;
			const batch = this.pendingGone;
			this.pendingGone = [];
			const silent = this.clearInBatch;
			this.clearInBatch = false;
			if (silent) return; // the loss flash carries the beat, not the kill mark
			const t = this.now();
			for (const e of batch) {
				this.bursts.push({ x: e.x, y: e.y, stamp: t });
				this.events.onEnemyGone?.(e);
			}
		});
	}

	projectileUpserted(p: Projectile): void {
		const existing = this.projectiles.get(p.id);
		const t = this.now();
		if (existing) {
			existing.prevX = existing.curX;
			existing.prevY = existing.curY;
			existing.curX = p.x;
			existing.curY = p.y;
			existing.stamp = t;
			existing.spanTicks = this.spanSince(existing.serverTick);
			existing.serverTick = this.serverTick ?? -1;
			existing.row = p;
		} else {
			this.projectiles.set(p.id, {
				prevX: p.x,
				prevY: p.y,
				curX: p.x,
				curY: p.y,
				stamp: t,
				spanTicks: 1,
				serverTick: this.serverTick ?? -1,
				row: p,
			});
		}
	}

	projectileDeleted(p: Projectile): void {
		this.projectiles.delete(p.id);
	}

	moduleUpserted(m: Module): boolean {
		const existing = this.modules.get(m.id);
		const t = this.now();
		if (existing) {
			const swapped =
				!!existing.row.programJson &&
				m.programJson !== existing.row.programJson;
			// Position lives in the row (placement/movement clamps server-side).
			existing.prevX = existing.curX;
			existing.prevY = existing.curY;
			existing.curX = m.x;
			existing.curY = m.y;
			existing.stamp = t;
			existing.spanTicks = this.spanSince(existing.serverTick);
			existing.serverTick = this.serverTick ?? -1;
			existing.row = m;
			if (swapped) existing.swappedAt = t; // W11: the dash flash beat
			return false;
		}
		this.modules.set(m.id, {
			prevX: m.x,
			prevY: m.y,
			curX: m.x,
			curY: m.y,
			stamp: t,
			spanTicks: 1,
			serverTick: this.serverTick ?? -1,
			row: m,
			swappedAt: null,
		});
		return true;
	}

	moduleDeleted(m: Module): void {
		this.modules.delete(m.id);
	}

	beamInserted(b: Beam): void {
		this.beams.set(b.id.toString(), { row: b, stamp: this.now() });
	}

	beamDeleted(b: Beam): void {
		this.beams.delete(b.id.toString());
	}

	// ---- interpolation ----

	/** Render-space position between the last two server states. alpha 0 = prev, 1 = cur.
	 *  W9: the pair spans `spanTicks` server ticks — dropped updates keep real speed. */
	static position(
		v: Interp,
		alpha: number,
		now: number,
	): { x: number; y: number } {
		// A fresh row fades its lerp over one tick; a stale pair (paused world)
		// rests fully on cur so the field never drifts ahead of the rows.
		const t = Math.min(
			1,
			Math.max(0, (now - v.stamp) / (v.spanTicks * MOTION.tickMs)),
		);
		const a = Math.min(alpha, t);
		return {
			x: v.prevX + (v.curX - v.prevX) * a,
			y: v.prevY + (v.curY - v.prevY) * a,
		};
	}

	/** Velocity estimate in units/tick from the stored pair (0 when still). */
	static velocity(v: Interp): { vx: number; vy: number } {
		return { vx: v.curX - v.prevX, vy: v.curY - v.prevY };
	}

	/** Drop aged transient effects. */
	prune(now: number = this.now()): void {
		this.bursts = this.bursts.filter((b) => now - b.stamp < MOTION.burstMs);
		this.spawnPulses = this.spawnPulses.filter(
			(p) => now - p.stamp < MOTION.spawnPulseMs,
		);
	}

	// ---- client-side mirrors (display only) ----

	/** The enemy a module's target mode resolves to — mirror of world.rs
	 * `ModuleReader::select` (strongest = max hp; advanced = closest to tower;
	 * nearest = closest to the module; ties break on lower id). */
	selectedTarget(module: Module): Enemy | null {
		let best: Enemy | null = null;
		for (const e of this.enemies.values()) {
			const row = e.row;
			if (!best) {
				best = row;
				continue;
			}
			if (betterTarget(module.targetMode, row, best, module.x, module.y))
				best = row;
		}
		return best;
	}

	/** Full HP for a row — priced the way the module prices its spawns (W7,
	 *  extended by 006 D2/P3): base × waveScale^(spawnWave−1) × archetype
	 *  mult × the spawn wave's boundary modifier. The elite's own roll is
	 *  per-enemy and never derivable, so an elite prices from its spawn-time
	 *  HP (the row arrives full); a straggler first seen already damaged
	 *  falls back to the formula, floored at the HP it currently shows —
	 *  the bar never claims damage the row cannot prove. */
	maxHp(e: Enemy): number {
		const hpMult = HP_MULT[e.kind] ?? 1.0;
		const wave = Math.max(1, e.spawnWave || 1);
		const mod = this.modifierFor(wave);
		const base =
			RUST.baseEnemyHp * RUST.waveScale ** (wave - 1) * hpMult * mod.hpMult;
		if (e.elite) {
			const seen = this.firstHp.get(e.id);
			if (seen !== undefined) return seen;
			return Math.max(base, e.hp);
		}
		return base;
	}

	/** The boundary roll a wave spawned under: the wave's own entry when it
	 *  was seen rolling, the live row while it is the current wave, neutral
	 *  otherwise (pre-connect stragglers from earlier waves). */
	private modifierFor(wave: number): WaveModifier {
		const seen = this.modifierByWave.get(wave);
		if (seen) return seen;
		if (this.world && Number(this.world.wave) === wave && this.waveState)
			return this.waveState.modifier;
		return NEUTRAL_MODIFIER;
	}
}

/** 006 D2: value equality on a boundary roll — the row object is new on
 *  every tick's update, so a changed ROLL (not a changed object) is what
 *  marks a boundary. */
function sameModifier(a: WaveModifier, b: WaveModifier): boolean {
	const tag = (m: WaveModifier): string =>
		typeof m.event === "string" ? m.event : (m.event?.tag ?? "None");
	return (
		tag(a) === tag(b) &&
		a.hpMult === b.hpMult &&
		a.speedMult === b.speedMult &&
		a.spawnIntervalMult === b.spawnIntervalMult &&
		a.elites === b.elites
	);
}

/** True when `candidate` beats `best` under the mode (server tie-break: lower id). */
function betterTarget(
	mode: string,
	candidate: Enemy,
	best: Enemy,
	mx: number,
	my: number,
): boolean {
	const cd =
		mode === "advanced"
			? Math.hypot(candidate.x, candidate.y)
			: Math.hypot(candidate.x - mx, candidate.y - my);
	const bd =
		mode === "advanced"
			? Math.hypot(best.x, best.y)
			: Math.hypot(best.x - mx, best.y - my);
	if (mode === "strongest") {
		if (candidate.hp !== best.hp) return candidate.hp > best.hp;
	} else {
		if (cd !== bd) return cd < bd;
	}
	return candidate.id < best.id;
}

/** World→screen transform: the arena fills the canvas, tower centered,
 * y-up like the sim's math. Also the inverse for click-to-place (W12). */
export class Viewport {
	cx = 0;
	cy = 0;
	scale = 1;

	fit(width: number, height: number): void {
		this.cx = width / 2;
		this.cy = height / 2;
		const reach = ARENA.radius + ARENA.margin;
		this.scale = Math.min(width, height) / (2 * reach);
	}

	toScreenX(x: number): number {
		return this.cx + x * this.scale;
	}

	toScreenY(y: number): number {
		return this.cy - y * this.scale;
	}

	len(units: number): number {
		return units * this.scale;
	}

	/** Screen point → world units (W12: the click angle drives placement). */
	toWorldX(sx: number): number {
		return (sx - this.cx) / this.scale;
	}

	toWorldY(sy: number): number {
		return (this.cy - sy) / this.scale;
	}
}
