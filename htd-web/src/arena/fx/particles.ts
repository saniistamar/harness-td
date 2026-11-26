// The arena's particles (008 P8.3): pooled emitters driven by a seeded
// source and the injected clock — no allocation at draw, deterministic
// for the frame sequence. A particle is (birth, velocity, life): its
// position is a pure function of the frame clock, so two arena runs with
// the same seed and clock produce the same pixels. The live budget is a
// token (default 512), oldest die first (a ring); per-type caps sit
// beside it in tokens. Reduced motion emits nothing and draws nothing.

import { CURVES, mixHex, PALETTE, FX as Tokens } from "../../tokens";
import type { Viewport } from "../viewport";
import { len, toScreenX, toScreenY } from "../viewport";

export type ParticleKind =
	| "spark"
	| "dust"
	| "spray"
	| "shard"
	| "leak"
	| "rim";

interface Particle {
	kind: ParticleKind;
	x: number;
	y: number;
	vx: number;
	vy: number;
	born: number;
	life: number;
	/** Screen-px radius (dots) or length (shards). */
	size: number;
	alpha: number;
	/** The slot this particle occupied when emitted — the ring's order. */
	seq: number;
}

export interface EmitRequest {
	readonly kind: ParticleKind;
	/** The burst origin, world units. */
	readonly x: number;
	readonly y: number;
	/** The emission axis (radians, world space); the cone spreads around it. */
	readonly angle: number;
	/** The count — token-derived at the call site, never a literal. */
	readonly count: number;
	readonly now: number;
	/** Speed multiplier (kill spray scales with the row's `r`). */
	readonly speedMult?: number;
}

export interface Particles {
	readonly emit: (request: EmitRequest) => void;
	readonly alive: () => number;
	/** Nothing here integrates — the clock alone ages particles; step only
	 *  sheds the dead so the pool reads true. */
	readonly step: (now: number) => void;
	readonly draw: (
		ctx: CanvasRenderingContext2D,
		vp: Viewport,
		now: number,
	) => void;
	readonly clear: () => void;
}

const COLOR: Record<ParticleKind, string> = {
	spark: PALETTE.accent,
	dust: PALETTE.warn,
	spray: PALETTE.fg,
	shard: PALETTE.fg,
	leak: PALETTE.danger,
	rim: PALETTE.accentDim,
};

const TOKENS: Record<
	ParticleKind,
	{ lifeMs: number; speed: number; radiusPx: number; alpha: number }
> = {
	spark: {
		lifeMs: Tokens.particles.spark.lifeMs,
		speed: Tokens.particles.spark.speed,
		radiusPx: Tokens.particles.spark.radiusPx,
		alpha: Tokens.particles.spark.alpha,
	},
	dust: {
		lifeMs: Tokens.particles.dust.lifeMs,
		speed: Tokens.particles.dust.speed,
		radiusPx: Tokens.particles.dust.radiusPx,
		alpha: Tokens.particles.dust.alpha,
	},
	spray: {
		lifeMs: Tokens.particles.spray.lifeMs,
		speed: Tokens.particles.spray.speed,
		radiusPx: Tokens.particles.spray.radiusPx,
		alpha: Tokens.particles.spray.alpha,
	},
	shard: {
		lifeMs: Tokens.particles.shard.lifeMs,
		speed: Tokens.particles.shard.speed,
		radiusPx: Tokens.particles.shard.lengthPx,
		alpha: 1,
	},
	leak: {
		lifeMs: Tokens.particles.leakSpark.lifeMs,
		speed: Tokens.particles.leakSpark.speed,
		radiusPx: Tokens.particles.leakSpark.radiusPx,
		alpha: Tokens.particles.leakSpark.alpha,
	},
	rim: {
		lifeMs: Tokens.particles.rimDust.lifeMs,
		speed: Tokens.particles.rimDust.speed,
		radiusPx: Tokens.particles.rimDust.radiusPx,
		alpha: Tokens.particles.rimDust.alpha,
	},
};

/** mulberry32 — the seeded source; the arena never touches Math.random. */
export const mulberry32 = (seed: number): (() => number) => {
	let a = seed >>> 0;
	return (): number => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

export const createParticles = (reduced: () => boolean): Particles => {
	const rng = mulberry32(Tokens.particles.seed);
	/** The ring: alive particles oldest-first; emitting at the budget
	 *  overwrites the oldest slot. */
	const ring: Array<Particle | undefined> = new Array(
		Tokens.particles.budget,
	).fill(undefined);
	let head = 0;
	let aliveCount = 0;
	let seq = 0;
	const perType = new Map<ParticleKind, number>();

	const aliveOf = (kind: ParticleKind): number => perType.get(kind) ?? 0;

	const replaceOldestOf = (kind: ParticleKind): number => {
		let oldest = -1;
		let oldestSeq = Number.MAX_SAFE_INTEGER;
		for (let i = 0; i < ring.length; i += 1) {
			const p = ring[i];
			if (p !== undefined && p.kind === kind && p.seq < oldestSeq) {
				oldest = i;
				oldestSeq = p.seq;
			}
		}
		return oldest;
	};

	const drop = (index: number): void => {
		const p = ring[index];
		if (p === undefined) return;
		ring[index] = undefined;
		aliveCount -= 1;
		perType.set(p.kind, (perType.get(p.kind) ?? 1) - 1);
	};

	return {
		emit: (request: EmitRequest): void => {
			if (reduced()) return;
			const token = TOKENS[request.kind];
			const speedMult = request.speedMult ?? 1;
			const cap =
				Tokens.particles.caps[
					request.kind as keyof typeof Tokens.particles.caps
				];
			for (let n = 0; n < request.count; n += 1) {
				// Per-type cap: the oldest of the kind dies first.
				if (aliveOf(request.kind) >= cap) {
					const slot = replaceOldestOf(request.kind);
					if (slot >= 0) drop(slot);
				}
				// The live budget: the oldest particle dies first (the ring).
				if (aliveCount >= Tokens.particles.budget) {
					drop(head);
				}
				const spread = (rng() - 0.5) * 2 * Tokens.particles.spread;
				const angle = request.angle + spread;
				const speed = token.speed * speedMult * (0.55 + 0.45 * rng());
				seq += 1;
				ring[head] = {
					kind: request.kind,
					x: request.x,
					y: request.y,
					vx: Math.cos(angle) * speed,
					vy: Math.sin(angle) * speed,
					born: request.now,
					life: token.lifeMs,
					size: token.radiusPx * (0.8 + 0.4 * rng()),
					alpha: token.alpha,
					seq,
				};
				head = (head + 1) % ring.length;
				aliveCount += 1;
				perType.set(request.kind, aliveOf(request.kind) + 1);
			}
		},
		alive: () => aliveCount,
		step: (now: number): void => {
			for (let i = 0; i < ring.length; i += 1) {
				const p = ring[i];
				if (p !== undefined && now - p.born >= p.life) drop(i);
			}
		},
		draw: (ctx, vp, now): void => {
			if (aliveCount === 0) return;
			for (const p of ring) {
				if (p === undefined) continue;
				const t = Math.min(1, Math.max(0, (now - p.born) / p.life));
				const x = p.x + (p.vx * t * p.life) / 1000;
				const y = p.y + (p.vy * t * p.life) / 1000;
				const alpha = p.alpha * CURVES.out(t);
				if (alpha <= 0.01) continue;
				ctx.globalAlpha = alpha;
				const color =
					p.kind === "shard"
						? mixHex(PALETTE.fg, PALETTE.accent, 0.4)
						: COLOR[p.kind];
				if (p.kind === "shard") {
					// A shard flies along its velocity: a short stroke pointing
					// the way it travels — death tells you the archetype (008 P8.1).
					const angle = Math.atan2(-p.vy, p.vx);
					const l = len(vp, p.size);
					ctx.strokeStyle = color;
					ctx.lineWidth = 1.5;
					ctx.beginPath();
					ctx.moveTo(toScreenX(vp, x), toScreenY(vp, y));
					ctx.lineTo(
						toScreenX(vp, x) + Math.cos(angle) * l * 2,
						toScreenY(vp, y) + Math.sin(angle) * l * 2,
					);
					ctx.stroke();
				} else {
					ctx.fillStyle = color;
					ctx.beginPath();
					ctx.arc(
						toScreenX(vp, x),
						toScreenY(vp, y),
						Math.max(0.8, p.size * (1 - t * 0.5)),
						0,
						Math.PI * 2,
					);
					ctx.fill();
				}
			}
			ctx.globalAlpha = 1;
		},
		clear: (): void => {
			ring.fill(undefined);
			head = 0;
			aliveCount = 0;
			perType.clear();
		},
	};
};
