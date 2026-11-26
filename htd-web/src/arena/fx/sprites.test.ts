// The sprites' contracts (008 P8.3, P8.5): every light sprite bakes once
// at the token size from the tokens, the named set is complete, and the
// vignette cache rebuilds only when the viewport or the band changes.

import { describe, expect, test } from "vitest";

import { FX as Tokens } from "../../tokens";
import { createSprites, type SpriteKey } from "./sprites";

const KEYS: ReadonlyArray<SpriteKey> = [
	"bolt",
	"shell",
	"beam",
	"tower",
	"kill",
	"leak",
	"bloom",
	"rim",
];

describe("the light sprites", () => {
	test("every named sprite bakes at the token size", () => {
		const sprites = createSprites();
		for (const key of KEYS) {
			const canvas = sprites.get(key);
			expect(canvas.width).toBe(Tokens.light.spritePx);
			expect(canvas.height).toBe(Tokens.light.spritePx);
		}
	});

	test("sprites bake once: the same instance returns", () => {
		const sprites = createSprites();
		expect(sprites.get("kill")).toBe(sprites.get("kill"));
	});

	test("the rim pool bakes as a sprite like the point sources", () => {
		// (Pixel inspection needs a real 2D context; happy-dom bakes blank
		// canvases, so the gradient's shape is asserted by the browser
		// captures.) The rim pool bakes at the token size like the rest.
		const sprites = createSprites();
		expect(sprites.get("rim").width).toBe(Tokens.light.spritePx);
	});

	test("the vignette cache rebuilds on any size or band change", () => {
		const sprites = createSprites();
		const calm = sprites.vignette.get(1512, 900, false);
		// Same size and band: cached.
		expect(sprites.vignette.get(1512, 900, false)).toBe(calm);
		// The cache holds one bake: a change rebuilds.
		expect(sprites.vignette.get(1512, 900, true)).not.toBe(calm);
		expect(sprites.vignette.get(390, 844, false)).not.toBe(calm);
		expect(sprites.vignette.get(1512, 900, false)).not.toBe(calm);
	});
});
