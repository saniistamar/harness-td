// The arena's light sprites (008 P8.3): radial gradients baked ONCE from
// the tokens, drawn with `lighter` by the light layer. The gradient ban
// covers board chrome only (008 D4) — light is the one place a gradient
// carries the arena's energy. Colors read the PALETTE keys (the
// load-bearing names); every radius, alpha, and stop is a token. No
// gradient is built per frame: `drawImage` of a baked sprite is the whole
// cost of a light.

import { mixHex, PALETTE, FX as Tokens } from "../../tokens";

/** A baked sprite's name — the light layer addresses pools by it. */
export type SpriteKey =
	| "bolt"
	| "shell"
	| "beam"
	| "tower"
	| "kill"
	| "leak"
	| "bloom"
	| "rim";

interface SpriteSpec {
	readonly core: string;
	readonly mid: string;
	readonly coreAlpha: number;
	readonly midAlpha: number;
	readonly edgeAlpha: number;
	/** The gradient's inner radius, as a share of the sprite's half — 0 is
	 *  a point source, higher reads as an area already lit. */
	readonly inner: number;
}

/** One spec per light token group; the values are the tokens, verbatim. */
const SPECS: Record<SpriteKey, SpriteSpec> = {
	// Projectile glows: small amber, larger amber-deep.
	bolt: spec(PALETTE.accent, Tokens.light.killFlash.alpha * 0.6, 0),
	shell: spec(PALETTE.warn, Tokens.light.killFlash.alpha * 0.7, 0.12),
	// The soft pool under a live beam.
	beam: spec(PALETTE.accent, Tokens.light.beamPool.alpha, 0.3),
	// The tower's warm pool — amber warmth over ivory-steel body.
	tower: spec(PALETTE.accent, Tokens.light.towerPool.calm, 0.25),
	// Impact flashes.
	kill: spec(PALETTE.accent, Tokens.light.killFlash.alpha, 0),
	leak: spec(PALETTE.danger, Tokens.light.leakFlash.alpha, 0),
	// The hot-swap bloom on a module.
	bloom: spec(PALETTE.accent, Tokens.light.swapBloom.alpha, 0.15),
	// The rim pool: transparent center, danger-tinted edge — drawn scaled
	// to the spawn rim, brightened with pressure.
	rim: {
		core: PALETTE.danger,
		mid: PALETTE.danger,
		coreAlpha: 0,
		midAlpha: 0,
		edgeAlpha: Tokens.light.rimPool.alpha,
		inner: 0.55,
	},
};

function spec(core: string, alpha: number, inner: number): SpriteSpec {
	return {
		core,
		mid: core,
		coreAlpha: alpha,
		midAlpha: alpha * 0.45,
		edgeAlpha: 0,
		inner,
	};
}

/** `#rrggbb` + alpha → `rgba(...)` for a canvas gradient stop. */
const withAlpha = (hex: string, alpha: number): string => {
	const r = Number.parseInt(hex.slice(1, 3), 16);
	const g = Number.parseInt(hex.slice(3, 5), 16);
	const b = Number.parseInt(hex.slice(5, 7), 16);
	return `rgba(${r},${g},${b},${alpha})`;
};

/** A baked sprite: a square canvas, the gradient filling it. */
const bake = (sizePx: number, s: SpriteSpec): HTMLCanvasElement => {
	const canvas = document.createElement("canvas");
	canvas.width = sizePx;
	canvas.height = sizePx;
	const ctx = canvas.getContext("2d");
	if (ctx === null) return canvas;
	const half = sizePx / 2;
	const gradient = ctx.createRadialGradient(
		half,
		half,
		s.inner * half,
		half,
		half,
		half,
	);
	gradient.addColorStop(0, withAlpha(s.core, s.coreAlpha));
	gradient.addColorStop(0.45, withAlpha(s.mid, s.midAlpha));
	gradient.addColorStop(1, withAlpha(s.core, s.edgeAlpha));
	ctx.fillStyle = gradient;
	ctx.fillRect(0, 0, sizePx, sizePx);
	return canvas;
};

/** The static vignette: a radial falloff on the stage frame — dark at the
 *  edges, clear at the center; the danger variant holds a danger tint
 *  under the W1 danger band (a state, not motion). Baked per viewport
 *  size and cached until the size changes. */
export interface VignetteCache {
	readonly get: (
		width: number,
		height: number,
		danger: boolean,
	) => HTMLCanvasElement;
}

const bakeVignette = (
	width: number,
	height: number,
	danger: boolean,
): HTMLCanvasElement => {
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, width);
	canvas.height = Math.max(1, height);
	const ctx = canvas.getContext("2d");
	if (ctx === null) return canvas;
	const radius = Math.hypot(width, height) / 2;
	const gradient = ctx.createRadialGradient(
		width / 2,
		height / 2,
		radius * 0.45,
		width / 2,
		height / 2,
		radius,
	);
	const tint = danger
		? mixHex(PALETTE.bg, PALETTE.danger, Tokens.vignette.dangerAlpha)
		: PALETTE.bg;
	gradient.addColorStop(0, withAlpha(tint, 0));
	gradient.addColorStop(
		1,
		withAlpha(
			danger ? PALETTE.danger : PALETTE.bg,
			danger
				? Tokens.vignette.dangerAlpha + Tokens.vignette.edgeAlpha * 0.4
				: Tokens.vignette.edgeAlpha,
		),
	);
	ctx.fillStyle = gradient;
	ctx.fillRect(0, 0, width, height);
	return canvas;
};

export const createVignetteCache = (): VignetteCache => {
	// Two slots — calm and danger — so a kick's danger draw never evicts
	// the calm bake (or vice versa): a one-slot cache rebuilt full-screen
	// gradients mid-beat (008 P8.6 retune 17).
	const slots = {
		calm: { width: -1, height: -1, baked: null as HTMLCanvasElement | null },
		danger: { width: -1, height: -1, baked: null as HTMLCanvasElement | null },
	};
	const slotFor = (danger: boolean) => (danger ? slots.danger : slots.calm);
	return {
		get(width: number, height: number, danger: boolean): HTMLCanvasElement {
			const slot = slotFor(danger);
			if (
				slot.baked === null ||
				width !== slot.width ||
				height !== slot.height
			) {
				slot.width = width;
				slot.height = height;
				slot.baked = bakeVignette(width, height, danger);
			}
			return slot.baked;
		},
	};
};

/** The sprite set, built once per arena mount. */
export interface Sprites {
	readonly get: (key: SpriteKey) => HTMLCanvasElement;
	readonly vignette: VignetteCache;
}

export const createSprites = (): Sprites => {
	const size = Tokens.light.spritePx;
	const baked = new Map<SpriteKey, HTMLCanvasElement>();
	return {
		get: (key: SpriteKey): HTMLCanvasElement => {
			let canvas = baked.get(key);
			if (canvas === undefined) {
				canvas = bake(size, SPECS[key]);
				baked.set(key, canvas);
			}
			return canvas;
		},
		vignette: createVignetteCache(),
	};
};
