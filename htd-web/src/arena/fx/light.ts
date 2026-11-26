// The arena's additive light (008 P8.3): a fixed pool of live pools drawn
// with `lighter`, each a baked sprite scaled to a world radius. A token
// caps the pool (default 64) — overflow drops the OLDEST light, never a
// glyph, and the paint order keeps light under glyphs regardless. All
// decay runs off the injected frame clock; nothing here allocates at
// draw time.

import { CURVES, FX as Tokens } from "../../tokens";
import type { Viewport } from "../viewport";
import { len, toScreenX, toScreenY } from "../viewport";
import type { SpriteKey, Sprites } from "./sprites";

/** One live pool: a sprite at a world position, fading over its ttl. */
interface PoolEntry {
	readonly key: SpriteKey;
	x: number;
	y: number;
	radius: number;
	alpha: number;
	readonly born: number;
	readonly ttl: number;
}

export interface LightRequest {
	readonly key: SpriteKey;
	readonly x: number;
	readonly y: number;
	readonly radius: number;
	readonly alpha: number;
	readonly born: number;
	readonly ttl: number;
}

export interface Lights {
	/** Add a pool; the oldest dies when the token cap is full. */
	readonly add: (light: LightRequest) => void;
	/** Live pools right now (the cap test reads this). */
	readonly live: () => number;
	/** Drop what has fully faded. */
	readonly step: (now: number) => void;
	/** The light layer: every live pool, `lighter`, under the glyphs. */
	readonly draw: (
		ctx: CanvasRenderingContext2D,
		vp: Viewport,
		sprites: Sprites,
		now: number,
	) => void;
	/** Drop everything (the arena restarts its field on remount). */
	readonly clear: () => void;
}

export const createLights = (): Lights => {
	const pool: PoolEntry[] = [];
	const add = (light: LightRequest): void => {
		if (pool.length >= Tokens.light.poolCap) {
			pool.shift();
		}
		pool.push({
			key: light.key,
			x: light.x,
			y: light.y,
			radius: light.radius,
			alpha: light.alpha,
			born: light.born,
			ttl: light.ttl,
		});
	};
	return {
		add,
		live: () => pool.length,
		step: (now: number): void => {
			for (let i = pool.length - 1; i >= 0; i -= 1) {
				const entry = pool[i] as PoolEntry;
				if (now - entry.born >= entry.ttl) pool.splice(i, 1);
			}
		},
		draw: (ctx, vp, sprites, now): void => {
			if (pool.length === 0) return;
			ctx.globalCompositeOperation = "lighter";
			for (const entry of pool) {
				const age = Math.min(1, Math.max(0, (now - entry.born) / entry.ttl));
				const alpha = entry.alpha * CURVES.linear(age);
				if (alpha <= 0) continue;
				const r = len(vp, entry.radius);
				ctx.globalAlpha = alpha;
				ctx.drawImage(
					sprites.get(entry.key),
					toScreenX(vp, entry.x) - r,
					toScreenY(vp, entry.y) - r,
					r * 2,
					r * 2,
				);
			}
			ctx.globalAlpha = 1;
			ctx.globalCompositeOperation = "source-over";
		},
		clear: (): void => {
			pool.length = 0;
		},
	};
};
