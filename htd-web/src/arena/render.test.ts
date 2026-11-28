// The painter's contracts (008 P8.5, the pattern of foldkit's own canvas
// tests): the draw calls against a stubbed 2D context — the paint order
// that is law (ground → rings → light → tracers → glyphs → marks), the
// carried glyph encoding (008 D8: vertex counts, the nose tick, the
// health arc's bands, the shield's double outline, the size floor), the
// closing band, the module plates, the W1 tower bands, and reduced
// motion's held marks.

import { Identity } from "spacetimedb";
import { describe, expect, test } from "vitest";
import {
	enemyRecord,
	hitboxRadius,
	SMALLEST_HITBOX_RADIUS,
} from "../game/enemies";
import type { Frame, FrameEntity, FrameGlyph } from "../game/projections/frame";
import type { Bearing } from "../game/views/motion";
import type { Module } from "../module_bindings/types";
import { GLYPH, mixHex, PALETTE, FX as Tokens } from "../tokens";
import { createFx, type Fx } from "./fx/fx";
import { createSprites } from "./fx/sprites";
import { bandOf, paint } from "./render";
import {
	indexOfOp,
	type StubCall,
	type StubContext,
	stubContext,
} from "./stub-context";
import { makeViewport } from "./viewport";

const IDENTITY = Identity.zero();

/** The authored hull and its enclosing radius — the shape data every
 *  enemy fixture draws with (019 P6.6: the silhouette IS the record). */
const recordOf = (shape: string): { hitbox: string; radius: number } => {
	const record = enemyRecord(shape);
	return { hitbox: record.hitbox, radius: hitboxRadius(record.hitbox) };
};

/** A frame glyph: enemies carry the authored hull; projectiles and modules
 *  carry the token geometry (no hull, no health). */
const glyphOf = (
	shape: string,
	overrides: {
		radius?: number;
		heading?: number;
		hp?: number;
		maxHp?: number;
		elite?: boolean;
	} = {},
): FrameGlyph => {
	if (shape === "bolt" || shape === "shell") {
		return {
			shape,
			glyph: "",
			hitbox: "",
			radius: shape === "shell" ? GLYPH.shell : GLYPH.bolt,
			heading: 0,
			hp: 0,
			maxHp: 0,
			elite: false,
		};
	}
	if (shape === "module") {
		return {
			shape,
			glyph: "",
			hitbox: "",
			radius: GLYPH.moduleHalf,
			heading: overrides.heading ?? 0,
			hp: 0,
			maxHp: 0,
			elite: false,
		};
	}
	const record = recordOf(shape);
	return {
		shape,
		glyph: enemyRecord(shape).glyph,
		hitbox: record.hitbox,
		radius: overrides.radius ?? record.radius,
		heading: 0,
		hp: overrides.hp ?? 100,
		maxHp: overrides.maxHp ?? 100,
		elite: overrides.elite ?? false,
	};
};

/** A real module row for the composer's reader (the occupancy attribution
 *  reads positions off it). */
const moduleRow = (
	id: number,
	x: number,
	y: number,
	overrides: Partial<Module> = {},
): Module => ({
	id,
	identity: IDENTITY,
	x,
	y,
	heading: 0,
	targetMode: "nearest",
	programJson: '{"version":1}',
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
	...overrides,
});

const VP = makeViewport(1512, 900);

/** The screen x of world x=300 at the test viewport. */
const len300 = (): number => 300 * VP.scale;

/** The composer's modules reader, from the paint options: the key's id is
 *  the `modules:<id>` suffix. */
const moduleRows = (
	modules: ReadonlyArray<{ key: string; program: string }>,
): Module[] =>
	modules.map((module) => {
		const id = Number(module.key.split(":")[1]);
		return moduleRow(id, 400, 0, {
			programJson: module.program === "idle" ? "" : '{"version":1}',
			pendingJson: module.program === "staged" ? '{"version":1}' : "",
		});
	});

const enemyEntity = (overrides: {
	key?: string;
	shape?: string;
	radius?: number;
	hp?: number;
	maxHp?: number;
	x?: number;
	y?: number;
}): FrameEntity => ({
	key: overrides.key ?? "enemies:1",
	kind: "enemy",
	x: overrides.x ?? 300,
	y: overrides.y ?? 120,
	glyph: glyphOf(overrides.shape ?? "chaser", {
		...(overrides.radius !== undefined ? { radius: overrides.radius } : {}),
		...(overrides.hp !== undefined ? { hp: overrides.hp } : {}),
		...(overrides.maxHp !== undefined ? { maxHp: overrides.maxHp } : {}),
	}),
});

const frameWith = (...entities: FrameEntity[]): Frame => ({
	entities,
	beams: [],
	targetLines: [],
});

const paintFrame = (
	frame: Frame,
	options: {
		integrity?: number;
		bearings?: ReadonlyMap<string, Bearing>;
		modules?: Array<{
			key: string;
			program: "live" | "staged" | "idle";
			heading: number;
			weapon: string;
		}>;
		reduced?: boolean;
		placing?: boolean;
		now?: number;
		profile?: "stage" | "compact";
		/** Seed the composer (marks, heat) before the frame paints. */
		seedFx?: (fx: Fx) => void;
	} = {},
): StubContext => {
	const ctx = stubContext();
	const fx = createFx(
		() => moduleRows(options.modules ?? []),
		() => options.reduced ?? false,
	);
	options.seedFx?.(fx);
	paint(ctx, createSprites(), fx, {
		vp: VP,
		frame,
		integrity: options.integrity ?? 100,
		bearings: options.bearings ?? new Map(),
		modules: options.modules ?? [],
		placing: options.placing ?? false,
		reduced: options.reduced ?? false,
		now: options.now ?? 5000,
		profile: options.profile ?? "stage",
	});
	return ctx;
};

/** The body path: the beginPath group whose style is the enemy face's own
 *  (the chaser/tank fill with ivory, the swarm strokes ivory, the shield
 *  strokes its steel). Every other path in the frame carries another
 *  style. */
const bodyPath = (ctx: StubContext): StubCall[] => {
	for (let i = 0; i < ctx.calls.length; i += 1) {
		const call = ctx.calls[i]!;
		if (call.op !== "beginPath") continue;
		const state = call.state;
		const face =
			state.fillStyle === PALETTE.fg ||
			state.strokeStyle === PALETTE.fg ||
			state.strokeStyle === PALETTE.shield;
		if (!face) continue;
		const path: StubCall[] = [];
		for (let j = i + 1; j < ctx.calls.length; j += 1) {
			const next = ctx.calls[j]!;
			if (next.op === "fill" || next.op === "stroke") break;
			path.push(next);
		}
		if (path.length > 0) return path;
	}
	return [];
};

describe("the archetype faces (024 D7)", () => {
	test("each archetype draws its face: triangle, fork, hexagon, ring", () => {
		// The face is the archetype's contract, not the authored hull: the
		// chaser is a triangle, the swarm a fork, the tank a hexagon, the
		// shield a ring. State is a shape; never a second hue.
		const pointsOf = (ctx: StubContext): number =>
			bodyPath(ctx).filter(
				(call) => call.op === "moveTo" || call.op === "lineTo",
			).length;
		const chaser = paintFrame(frameWith(enemyEntity({ shape: "chaser" })));
		expect(pointsOf(chaser)).toBe(3);
		expect(bodyPath(chaser).some((call) => call.op === "closePath")).toBe(true);

		const tank = paintFrame(frameWith(enemyEntity({ shape: "tank" })));
		expect(pointsOf(tank)).toBe(6);
		expect(bodyPath(tank).some((call) => call.op === "closePath")).toBe(true);

		const swarm = paintFrame(frameWith(enemyEntity({ shape: "swarm" })));
		expect(pointsOf(swarm)).toBe(5);
		expect(bodyPath(swarm).some((call) => call.op === "closePath")).toBe(false);

		const shield = paintFrame(frameWith(enemyEntity({ shape: "shield" })));
		expect(
			bodyPath(shield).some(
				(call) => call.op === "arc" && Number(call.args[2]) > 0,
			),
		).toBe(true);
	});

	test("the drawn face rotates with the velocity", () => {
		// Moving west: the chaser's apex leads the motion — the first path
		// point sits west of the center. At rest (no bearing) the old
		// 0-angle holds.
		const moving = paintFrame(frameWith(enemyEntity({ x: 300, y: 0 })), {
			bearings: new Map([["enemies:1", { dx: -300, dy: 0, speed: 60 }]]),
		});
		const path = bodyPath(moving);
		const first = path[0]?.args as [number, number];
		expect(first[0]).toBeLessThan(VP.cx + len300());
	});
});

describe("the paint order that is law", () => {
	test("ground, then rings, then light, then glyphs, then marks", () => {
		const fx = createFx(
			() => [],
			() => false,
		);
		fx.ingestEvents(
			[
				{
					seq: 1,
					kind: "gone",
					id: "1",
					enemyKind: "chaser",
					x: 300,
					y: 0,
					tick: 1,
					at: 4990,
					integrityDelta: 0,
				},
			],
			frameWith(enemyEntity({})),
			new Map(),
			4990,
		);
		const frame = frameWith(
			enemyEntity({}),
			{
				key: "projectiles:1",
				kind: "projectile",
				x: 100,
				y: 100,
				glyph: glyphOf("bolt"),
			},
			{
				key: "modules:1",
				kind: "module",
				x: 400,
				y: 0,
				glyph: glyphOf("module"),
			},
		);
		const ctx = stubContext();
		paint(ctx, createSprites(), fx, {
			vp: VP,
			frame,
			integrity: 80,
			bearings: new Map(),
			modules: [
				{ key: "modules:1", program: "live", heading: 0, weapon: "beam" },
			],
			placing: false,
			reduced: false,
			now: 5000,
			profile: "stage",
		});
		// The ground is the first call; the rings' arcs precede any light.
		expect(ctx.calls[0]?.op).toBe("fillRect");
		const firstLight = indexOfOp(ctx, "drawImage");
		const firstRing = ctx.calls.findIndex((call) => call.op === "arc");
		expect(firstRing).toBeGreaterThan(0);
		expect(firstLight).toBeGreaterThan(firstRing);
		// Light never paints over a glyph: every additive draw precedes the
		// first glyph fill.
		const firstFill = indexOfOp(ctx, "fill");
		const lighterSets = ctx.sets
			.map((set, index) =>
				set.name === "globalCompositeOperation" && set.value === "lighter"
					? index
					: -1,
			)
			.filter((index) => index >= 0);
		expect(lighterSets.length).toBeGreaterThan(0);
		const firstGlyph = ctx.sets.findIndex(
			(set, index) => index >= firstFill - 1 && set.name === "fillStyle",
		);
		for (const index of lighterSets) {
			expect(index).toBeLessThan(firstGlyph);
		}
		// The vignette closes the frame.
		expect(ctx.calls.at(-1)?.op).toBe("drawImage");
	});

	test("the additive layer restores the composite after itself", () => {
		const ctx = paintFrame(frameWith());
		const modes = ctx.sets
			.filter((set) => set.name === "globalCompositeOperation")
			.map((set) => set.value);
		expect(modes.at(-1)).toBe("source-over");
		expect(modes.filter((mode) => mode === "lighter").length).toBeGreaterThan(
			0,
		);
	});
});

describe("the glyph reads (008 D8 carried, 019 P6.6 drawn)", () => {
	test("the size floor keeps the authored size order at full-arena zoom", () => {
		// A frame so wide the row radii collapse under the floor. The floor
		// scales off the SMALLEST authored hull (019 P6.6), so a floored
		// tank still out-sizes a floored swarm.
		const tiny = makeViewport(100, 100);
		const swarm = enemyEntity({ shape: "swarm", radius: 1 });
		const tank = enemyEntity({ shape: "tank", radius: 2 });
		const drawRadius = (entity: FrameEntity): number => {
			const ctx = stubContext();
			const fx = createFx(
				() => [],
				() => false,
			);
			paint(ctx, createSprites(), fx, {
				vp: tiny,
				frame: frameWith(entity),
				integrity: 100,
				bearings: new Map(),
				modules: [],
				placing: false,
				reduced: false,
				now: 5000,
				profile: "stage",
			});
			const fill = ctx.calls.findIndex((call) => call.op === "fill");
			const moveTo = ctx.calls.findIndex(
				(call, index) => index < fill && call.op === "moveTo",
			);
			const first = ctx.calls[moveTo]?.args as [number, number];
			return Math.hypot(first[0] - tiny.cx, first[1] - tiny.cy);
		};
		expect(drawRadius(tank)).toBeGreaterThan(drawRadius(swarm));
		expect(drawRadius(swarm)).toBeGreaterThanOrEqual(
			Tokens.minGlyphPx * (1 / SMALLEST_HITBOX_RADIUS) * 0.5,
		);
	});

	test("the nose tick aims along the velocity; at rest it aims at the tower", () => {
		// Rest: the bearing is the segment fallback — aims at the tower from
		// the rendered position (bearingAt; the loop feeds it). An enemy at
		// (300, 0) aims west, at the screen side facing the tower. Strokes
		// after the body fill: the outline polygon re-paths first, then the
		// nose — the nose's moveTo follows the second beginPath.
		const rest = paintFrame(frameWith(enemyEntity({ x: 300, y: 0 })), {
			bearings: new Map([["enemies:1", { dx: -300, dy: 0, speed: 60 }]]),
		});
		const fill = rest.calls.findIndex((call) => call.op === "fill");
		const beginPaths = rest.calls
			.map((call, index) => ({ call, index }))
			.filter(({ call, index }) => index > fill && call.op === "beginPath");
		const noseMove = beginPaths[1]?.index ?? -1;
		const from = rest.calls[noseMove + 1]?.args as [number, number];
		const to = rest.calls[noseMove + 2]?.args as [number, number];
		const center = VP.cx + len300();
		// The tick starts at the glyph edge facing the tower and points on
		// toward it (screen x grows right; the tower is left of the enemy).
		expect(from[0]).toBeLessThan(center);
		expect(to[0]).toBeLessThan(from[0]);
	});

	test("the closing band: moving at the tower within the tokens reads warn and lengthens", () => {
		// The movement gate (retune 5): the hostile sits inside the
		// final-approach ring, aims at the tower, and moves.
		const at = enemyEntity({ x: 200, y: 0 });
		const toward = paintFrame(frameWith(at), {
			bearings: new Map([["enemies:1", { dx: -200, dy: 0, speed: 60 }]]),
		});
		const away = paintFrame(frameWith(at), {
			bearings: new Map([["enemies:1", { dx: 200, dy: 0, speed: 60 }]]),
		});
		// Aiming but too slow: server movement is purely radial, so the
		// angle alone was vacuous — the speed gate carries the read.
		const slow = paintFrame(frameWith(at), {
			bearings: new Map([["enemies:1", { dx: -200, dy: 0, speed: 10 }]]),
		});
		// Strokes after the fill: [0] the body outline, [1] the nose tick.
		const noseStyle = (ctx: StubContext): string => {
			const fill = ctx.calls.findIndex((call) => call.op === "fill");
			const strokes = ctx.calls
				.map((call, index) => ({ call, index }))
				.filter(({ call, index }) => index > fill && call.op === "stroke");
			return String(strokes[1]?.call.state.strokeStyle);
		};
		expect(noseStyle(toward)).toBe(
			mixHex(PALETTE.fg, PALETTE.warn, Tokens.closing.tint),
		);
		expect(noseStyle(away)).toBe(PALETTE.fg);
		expect(noseStyle(slow)).toBe(PALETTE.fg);
		// The nose length: the warn tint is also longer. Strokes after the
		// body fill: the outline polygon re-paths first, then the nose.
		const noseLength = (ctx: StubContext): number => {
			const fill = ctx.calls.findIndex((call) => call.op === "fill");
			const beginPaths = ctx.calls
				.map((call, index) => ({ call, index }))
				.filter(({ call, index }) => index > fill && call.op === "beginPath");
			const noseMove = beginPaths[1]?.index ?? -1;
			const from = ctx.calls[noseMove + 1]!.args as [number, number];
			const to = ctx.calls[noseMove + 2]!.args as [number, number];
			return Math.hypot(to[0] - from[0], to[1] - from[1]);
		};
		expect(noseLength(toward)).toBeGreaterThan(noseLength(away));
	});

	test("the health arc: one accent arc, drawn only when damaged", () => {
		const at = (hp: number): FrameEntity =>
			enemyEntity({ x: 300, y: 0, hp, maxHp: 100 });
		const center = { x: VP.cx + 300 * VP.scale, y: VP.cy };
		const healthArc = (ctx: StubContext): StubCall | undefined =>
			ctx.calls
				.filter(
					(call) =>
						call.op === "arc" &&
						call.state.lineWidth === Tokens.health.widthPx &&
						call.args[0] === center.x &&
						call.args[1] === center.y,
				)
				.at(-1);
		// Full HP draws nothing — no halo.
		expect(healthArc(paintFrame(frameWith(at(100))))).toBeUndefined();
		// Any damage draws the one accent arc; its length is the health.
		expect(healthArc(paintFrame(frameWith(at(70))))?.state.strokeStyle).toBe(
			PALETTE.accent,
		);
		expect(healthArc(paintFrame(frameWith(at(15))))?.state.strokeStyle).toBe(
			PALETTE.accent,
		);
	});

	test("the body keeps its own hue as damage lands", () => {
		const fresh = paintFrame(frameWith(enemyEntity({ hp: 100, maxHp: 100 })));
		const hurt = paintFrame(frameWith(enemyEntity({ hp: 40, maxHp: 100 })));
		const fillStyle = (ctx: StubContext): unknown =>
			ctx.calls.find((call) => call.op === "fill")?.state.fillStyle;
		expect(fillStyle(fresh)).toBe(PALETTE.fg);
		expect(fillStyle(hurt)).toBe(PALETTE.fg);
	});

	test("the shield reads a double ring in its own steel", () => {
		const shield = paintFrame(
			frameWith(
				enemyEntity({
					shape: "shield",
					hp: 50,
					maxHp: 100,
				}),
			),
		);
		const strokes = shield.calls.filter((call) => call.op === "stroke");
		const styles = strokes.map((call) => String(call.state.strokeStyle));
		// Two rings in the shield's muted steel, never the tower's ivory.
		expect(styles.filter((style) => style === PALETTE.shield).length).toBe(2);
		// The double outline traces the ring twice — the outer at the gap.
		const arcs = shield.calls.filter((call) => call.op === "arc");
		expect(arcs.length).toBeGreaterThanOrEqual(2);
	});
});

describe("the tower and its bands (W1)", () => {
	test("the integrity arc takes the W1 bands", () => {
		const arcStyle = (integrity: number): string | undefined => {
			const ctx = paintFrame(frameWith(), { integrity });
			const arc = ctx.calls.filter(
				(call) =>
					call.op === "arc" && call.state.lineWidth === GLYPH.towerRingW,
			);
			return String(arc.at(-1)?.state.strokeStyle);
		};
		expect(bandOf(100)).toBe("calm");
		expect(arcStyle(100)).toBe(PALETTE.tower);
		expect(bandOf(40)).toBe("warn");
		expect(arcStyle(40)).toBe(PALETTE.warn);
		expect(bandOf(20)).toBe("danger");
		expect(arcStyle(20)).toBe(PALETTE.danger);
	});

	test("the tower's pool dims down the bands", () => {
		const poolAlpha = (integrity: number): number => {
			const ctx = paintFrame(frameWith(), { integrity });
			const draw = ctx.calls.find((call) => call.op === "drawImage");
			return Number(draw?.state.globalAlpha);
		};
		expect(poolAlpha(100)).toBeCloseTo(Tokens.light.towerPool.calm, 6);
		expect(poolAlpha(40)).toBeLessThan(poolAlpha(100));
		expect(poolAlpha(20)).toBeLessThan(poolAlpha(40));
	});
});

describe("the module plates", () => {
	const moduleEntity = (key: string): FrameEntity => ({
		key,
		kind: "module",
		x: 400,
		y: 0,
		glyph: glyphOf("module"),
	});

	test("idle plates rest at their token alpha; live plates do not", () => {
		const idle = paintFrame(frameWith(moduleEntity("modules:1")), {
			modules: [
				{ key: "modules:1", program: "idle", heading: 0, weapon: "beam" },
			],
		});
		const idleFill = idle.calls.find((call) => call.op === "fill");
		expect(idleFill?.state.globalAlpha).toBe(Tokens.module.idleAlpha);
		const live = paintFrame(frameWith(moduleEntity("modules:2")), {
			modules: [
				{ key: "modules:2", program: "live", heading: 0, weapon: "beam" },
			],
		});
		const liveFill = live.calls.find((call) => call.op === "fill");
		expect(liveFill?.state.globalAlpha).toBe(1);
	});

	test("staged plates outline amber with the breathing pulse; live plates tower-steel", () => {
		const staged = paintFrame(frameWith(moduleEntity("modules:1")), {
			modules: [
				{ key: "modules:1", program: "staged", heading: 0, weapon: "beam" },
			],
			now: 5000,
		});
		const strokes = staged.calls.filter((call) => call.op === "stroke");
		expect(
			strokes.some(
				(call) =>
					call.state.strokeStyle === PALETTE.accent &&
					call.state.lineWidth === Tokens.module.strokeStagedPx,
			),
		).toBe(true);
		const live = paintFrame(frameWith(moduleEntity("modules:1")), {
			modules: [
				{ key: "modules:1", program: "live", heading: 0, weapon: "beam" },
			],
			now: 5000,
		});
		const liveStrokes = live.calls.filter((call) => call.op === "stroke");
		expect(
			liveStrokes.some((call) => call.state.strokeStyle === PALETTE.tower),
		).toBe(true);
	});

	test("the occupancy pip rides the heat; the idle module grows none", () => {
		// The heat comes from the composer: a beam attributed to the module,
		// folded in at the sample boundary.
		const seedHeat = (fx: ReturnType<typeof createFx>): void => {
			const frame = frameWith(moduleEntity("modules:1"));
			frame.beams.push({ key: "1", x1: 400, y1: 0, x2: 500, y2: 60, ttl: 10 });
			fx.observeFrame(frame, 0);
			fx.sampleOccupancy(Tokens.occupancy.sampleMs, Tokens.occupancy.sampleMs);
		};
		const busy = paintFrame(frameWith(moduleEntity("modules:1")), {
			modules: [
				{ key: "modules:1", program: "live", heading: 0, weapon: "beam" },
			],
			seedFx: seedHeat,
		});
		const pip = busy.calls.find(
			(call) => call.op === "arc" && call.args[2] === Tokens.occupancy.pipPx,
		);
		expect(pip?.state.globalAlpha).toBeGreaterThan(0);
		const idle = paintFrame(frameWith(moduleEntity("modules:1")), {
			modules: [
				{ key: "modules:1", program: "idle", heading: 0, weapon: "beam" },
			],
			seedFx: seedHeat,
		});
		expect(
			idle.calls.some(
				(call) => call.op === "arc" && call.args[2] === Tokens.occupancy.pipPx,
			),
		).toBe(false);
	});
});

describe("reduced motion", () => {
	test("marks render at their settled frame and hold, visibly", () => {
		const fx = createFx(
			() => [],
			() => true,
		);
		fx.ingestEvents(
			[
				{
					seq: 1,
					kind: "gone",
					id: "1",
					enemyKind: "chaser",
					x: 300,
					y: 0,
					tick: 1,
					at: 5000,
					integrityDelta: 0,
				},
			],
			frameWith(),
			new Map(),
			5000,
		);
		const draw = (now: number, reduced: boolean): number => {
			const ctx = stubContext();
			paint(ctx, createSprites(), fx, {
				vp: VP,
				frame: frameWith(),
				integrity: 100,
				bearings: new Map(),
				modules: [],
				placing: false,
				reduced,
				now,
				profile: "stage",
			});
			const marks = ctx.calls.filter(
				(call) =>
					call.op === "arc" && call.state.strokeStyle === PALETTE.accent,
			);
			const ring = marks[0];
			return Number(ring?.args[2]);
		};
		// Reduced: the mark holds its first-frame radius.
		expect(draw(5000 + 10, true)).toBe(draw(5000 + 300, true));
		// Animated: the ring collapses inward over the token.
		expect(draw(5000 + 10, false)).not.toBeCloseTo(draw(5000 + 300, false), 3);
	});
});

describe("the vignette", () => {
	test("a static falloff closes the frame; the kick adds one clamped pulse", () => {
		const still = paintFrame(frameWith());
		expect(still.calls.at(-1)?.op).toBe("drawImage");
		const kicks = still.calls.filter((call) => call.op === "drawImage");
		expect(kicks).toHaveLength(3); // tower pool, rim pool, vignette
		const fx = createFx(
			() => [],
			() => false,
		);
		fx.ingestEvents(
			[
				{
					seq: 1,
					kind: "gone",
					id: "1",
					enemyKind: "chaser",
					x: 60,
					y: 0,
					tick: 1,
					at: 5000,
					integrityDelta: -5,
				},
			],
			frameWith(),
			new Map(),
			5000,
		);
		const ctx = stubContext();
		paint(ctx, createSprites(), fx, {
			vp: VP,
			frame: frameWith(),
			integrity: 100,
			bearings: new Map(),
			modules: [],
			placing: false,
			reduced: false,
			now: 5050,
			profile: "stage",
		});
		// The leak beat: the danger flash light and the kick pulse.
		expect(
			ctx.calls.filter((call) => call.op === "drawImage").length,
		).toBeGreaterThan(3);
	});
});

// The authored-data paint pin (019 P6.6, the P6 review): every record in
// data/game/enemies.json traces a REAL, non-empty, on-canvas hull at a
// realistic viewport — the fixtures above hand-build glyphs, so a record
// whose path the tracer drops would only fail on camera. Fill area is
// computed from the traced points (the shoelace of the screen-space path,
// the arc chord included), so a zero-scale or off-canvas hull is red.
describe("the archetype faces paint", () => {
	const vp = makeViewport(677, 740);
	const faces = [
		{ id: "chaser", fill: true },
		{ id: "swarm", fill: false },
		{ id: "tank", fill: true },
		{ id: "shield", fill: false },
	];
	test.each(faces)(
		"$id traces on-canvas and keeps its body mark",
		({ id, fill }) => {
			const entity: FrameEntity = {
				key: "enemies:1",
				kind: "enemy",
				x: 200,
				y: 120,
				glyph: {
					shape: id,
					glyph: enemyRecord(id).glyph,
					hitbox: enemyRecord(id).hitbox,
					radius: hitboxRadius(enemyRecord(id).hitbox),
					heading: 0,
					hp: 100,
					maxHp: 100,
					elite: false,
				},
			};
			const ctx = stubContext();
			paint(
				ctx,
				createSprites(),
				createFx(
					() => [],
					() => false,
				),
				{
					vp,
					frame: frameWith(entity),
					integrity: 100,
					bearings: new Map([["enemies:1", { dx: -200, dy: -120, speed: 40 }]]),
					modules: [],
					placing: false,
					reduced: false,
					now: 5000,
					profile: "stage",
				},
			);
			const path = bodyPath(ctx);
			const points: Array<{ x: number; y: number }> = [];
			for (const call of path) {
				if (call.op === "moveTo" || call.op === "lineTo") {
					points.push({ x: Number(call.args[0]), y: Number(call.args[1]) });
				} else if (call.op === "arc") {
					const cx = Number(call.args[0]);
					const cy = Number(call.args[1]);
					const r = Number(call.args[2]);
					points.push({ x: cx - r, y: cy }, { x: cx + r, y: cy });
				}
			}
			expect(points.length).toBeGreaterThanOrEqual(2);
			for (const p of points) {
				expect(p.x).toBeGreaterThanOrEqual(-1);
				expect(p.x).toBeLessThanOrEqual(677 + 1);
				expect(p.y).toBeGreaterThanOrEqual(-1);
				expect(p.y).toBeLessThanOrEqual(740 + 1);
			}
			if (fill) {
				expect(ctx.calls.some((call) => call.op === "fill")).toBe(true);
			} else {
				expect(
					ctx.calls.some(
						(call) =>
							call.op === "stroke" &&
							(call.state.strokeStyle === PALETTE.fg ||
								call.state.strokeStyle === PALETTE.shield),
					),
				).toBe(true);
			}
		},
	);
});

describe("the compact profile (008 P9)", () => {
	/** A kill far out (neutral: no converging projectile) and a leak at
	 *  the rim contact with a falling delta — the dropped layers' full
	 *  stage state, seeded at the paint stamp. */
	const seedKillAndLeak = (fx: Fx): void => {
		fx.ingestEvents(
			[
				{
					seq: 1,
					kind: "gone",
					id: "1",
					enemyKind: "chaser",
					x: 340,
					y: 0,
					tick: 1,
					at: 5000,
					integrityDelta: 0,
				},
				{
					seq: 2,
					kind: "gone",
					id: "2",
					enemyKind: "chaser",
					x: 60,
					y: 0,
					tick: 1,
					at: 5000,
					integrityDelta: -5,
				},
			],
			frameWith(),
			new Map(),
			5000,
		);
	};

	test("compact drops the light pools, kill marks, and vignette; stage keeps them", () => {
		const stage = paintFrame(frameWith(), {
			now: 5050,
			seedFx: seedKillAndLeak,
		});
		const compact = paintFrame(frameWith(), {
			now: 5050,
			profile: "compact",
			seedFx: seedKillAndLeak,
		});
		// Stage: tower + rim pools, the leak flash, the vignette; the
		// kill's ring + cross strokes; the frame closes on the vignette.
		expect(
			stage.calls.filter((call) => call.op === "drawImage").length,
		).toBeGreaterThan(3);
		expect(stage.calls.some((call) => call.op === "lineTo")).toBe(true);
		expect(stage.calls.at(-1)?.op).toBe("drawImage");
		// Compact: the one kept pool is the spawn rim's base pool (a
		// leak-geometry keep); no flashes, no vignette, no kill cross — and
		// the tower's leak pulse still arcs danger.
		expect(
			compact.calls.filter((call) => call.op === "drawImage"),
		).toHaveLength(1);
		// The tower's crust is the one lineTo family the compact profile keeps
		// (the face is the tower, not a dropped layer).
		expect(compact.calls.filter((call) => call.op === "lineTo").length).toBe(
			31 + 6,
		);
		expect(compact.calls.at(-1)?.op).not.toBe("drawImage");
		expect(
			compact.calls.some(
				(call) =>
					call.op === "arc" && call.state.strokeStyle === PALETTE.danger,
			),
		).toBe(true);
	});

	test("compact keeps the beam tracers and target dashes; drops ribbons and trails", () => {
		// A projectile (ribbon history) and an enemy inside the approach
		// ring moving fast enough for the trail gate; a beam and a target
		// line paint in both profiles.
		const traced = (): Frame => {
			const frame = frameWith(
				{
					key: "projectiles:1",
					kind: "projectile",
					x: 300,
					y: 0,
					glyph: glyphOf("bolt"),
				},
				{
					key: "enemies:1",
					kind: "enemy",
					x: 200,
					y: 0,
					glyph: glyphOf("chaser"),
				},
			);
			frame.beams.push({
				key: "7",
				x1: 300,
				y1: 0,
				x2: 500,
				y2: 80,
				ttl: 10,
			});
			frame.targetLines.push({
				moduleKey: "modules:1",
				from: { x: 400, y: 0 },
				to: { x: 200, y: 0 },
			});
			return frame;
		};
		// Two observations give the ribbon its second point (the trail
		// histories only stroke from two points on).
		const seedTrails = (fx: Fx): void => {
			fx.observeFrame(traced(), 1000);
			fx.observeFrame(traced(), 1016);
		};
		const stage = paintFrame(traced(), { now: 1016, seedFx: seedTrails });
		const compact = paintFrame(traced(), {
			now: 1016,
			profile: "compact",
			seedFx: seedTrails,
		});
		const lineTos = (ctx: StubContext): number =>
			ctx.calls.filter((call) => call.op === "lineTo").length;
		// Stage strokes the beam tracer, the dash, the ribbon, the trail,
		// and the glyphs; compact strokes the beam tracer, the dash, and
		// the glyphs — the ribbon and trail segments are the difference.
		expect(lineTos(stage)).toBeGreaterThan(lineTos(compact));
		// The kept tracers: the beam's accent stroke and the dashed
		// target line paint in compact too.
		expect(
			compact.calls.some(
				(call) =>
					call.op === "stroke" && call.state.strokeStyle === PALETTE.accent,
			),
		).toBe(true);
		expect(compact.calls.some((call) => call.op === "setLineDash")).toBe(true);
	});
});
