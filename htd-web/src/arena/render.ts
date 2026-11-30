// The arena painter (008 P8.2): the tarmac window, drawn in the paint
// order that is law — ground → rings → light → tracers → glyphs → marks —
// so light never paints over a glyph and never reduces its contrast. The
// carried glyph encoding (008 D8, the contract) draws here: archetype as
// vertex count, the heading nose tick, health as arc length with a damage
// hue, the shield's double outline, the 6 px size floor, tower plates,
// and the one granted addition — the closing band. Everything reads the
// tokens; nothing here carries a magic number.

import { bossAt } from "../game/bosses";
import type { Cosmetics } from "../game/cosmetics";
import { DEFAULT_COSMETICS, towerSkinColour } from "../game/cosmetics";
import { SMALLEST_HITBOX_RADIUS } from "../game/enemies";
import type { Frame } from "../game/projections/frame";
import type { Bearing } from "../game/views/motion";
import {
	ARENA,
	CURVES,
	GLYPH,
	mixHex,
	PALETTE,
	RUST,
	FX as Tokens,
	WARNING,
} from "../tokens";
import type { Fx } from "./fx/fx";
import type { Sprites } from "./fx/sprites";
import { len, toScreenX, toScreenY, type Viewport } from "./viewport";

/** Floating-point guard only — never a drawn size. */
const EPSILON = 1e-6;

/** The core's health band, off the ONE threshold system (W1). */
export type Band = "calm" | "warn" | "danger";

export const bandOf = (health: number): Band => {
	const frac = health / RUST.healthMax;
	if (frac <= WARNING.danger / 100) return "danger";
	if (frac <= WARNING.warn / 100) return "warn";
	return "calm";
};

/** What the painter needs per frame beyond the projection: the world
 *  singleton reads, the tower program states, and the bearing map. The
 *  occupancy heat, the beam appearances, and the marks all read from the
 *  composer the loop steps. Positions all come from the frame (D6). */
export interface PaintInput {
	readonly vp: Viewport;
	readonly frame: Frame;
	readonly health: number;
	readonly bearings: ReadonlyMap<string, Bearing>;
	readonly towers: ReadonlyArray<{
		readonly key: string;
		readonly program: "live" | "staged" | "idle";
		readonly heading: number;
		readonly weapon: string;
		/** The owner's minted hue (027 R34/R46): a live tower wears it as
		 *  its fill wash; staged/idle stay hollow. */
		readonly colour: string | null;
		/** The Module's cosmetic read — a client-side skin only. */
		readonly cosmetics?: Cosmetics;
	}>;
	readonly reduced: boolean;
	readonly now: number;
	/** The room's pick (027 R7), as the frame's entity key: the canvas
	 *  rings the body the viewer answers. Absent when nothing is picked. */
	readonly selected?: string | null;
	/** Which profile paints: the compact miniature skips the dropped
	 *  layers (008 P9) — the light pools, the tracers' ribbons and
	 *  approach trails, the kill marks, the particles, the vignette, and
	 *  the kick. Everything else paints unchanged in both. */
	readonly profile: "stage" | "compact";
}

const BAND_CORE_ALPHA = {
	calm: Tokens.light.corePool.calm,
	warn: Tokens.light.corePool.warn,
	danger: Tokens.light.corePool.danger,
} as const;

const BAND_ARC_COLOR = {
	calm: PALETTE.core,
	warn: PALETTE.warn,
	danger: PALETTE.danger,
} as const;

/** Screen-space angle from a world-space bearing (screen y is flipped). */
const screenAngle = (bearing: { dx: number; dy: number }): number =>
	Math.atan2(-bearing.dy, bearing.dx);

/** The enemy glyph radius under the size floor (008 D8, never-move 9): the
 *  floor scales with the row's radius relative to the smallest AUTHORED
 *  hitbox (019 P6.6 reads the size floor's reference from data), so a
 *  floored tank still out-sizes a floored swarm. */
const glyphRadius = (vp: Viewport, rowRadius: number): number =>
	Math.max(
		len(vp, rowRadius),
		Tokens.minGlyphPx * (rowRadius / SMALLEST_HITBOX_RADIUS),
	);

const roundRectPath = (
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	w: number,
	h: number,
	r: number,
): void => {
	ctx.beginPath();
	ctx.moveTo(x + r, y);
	ctx.arcTo(x + w, y, x + w, y + h, r);
	ctx.arcTo(x + w, y + h, x, y + h, r);
	ctx.arcTo(x, y + h, x, y, r);
	ctx.arcTo(x, y, x + w, y, r);
	ctx.closePath();
};

const strokeTrail = (
	ctx: CanvasRenderingContext2D,
	vp: Viewport,
	history: { points: ReadonlyArray<{ x: number; y: number }> },
	color: string,
	headAlpha: number,
	tailAlpha: number,
	widthPx: number,
): void => {
	const points = history.points;
	if (points.length < 2) return;
	ctx.lineCap = "round";
	for (let i = 1; i < points.length; i += 1) {
		const a = points[i - 1];
		const b = points[i];
		if (a === undefined || b === undefined) continue;
		const t = i / (points.length - 1);
		ctx.globalAlpha = tailAlpha + (headAlpha - tailAlpha) * t;
		ctx.strokeStyle = color;
		ctx.lineWidth = widthPx;
		ctx.beginPath();
		ctx.moveTo(toScreenX(vp, a.x), toScreenY(vp, a.y));
		ctx.lineTo(toScreenX(vp, b.x), toScreenY(vp, b.y));
		ctx.stroke();
	}
	ctx.lineCap = "butt";
	ctx.globalAlpha = 1;
};

// ---- the layers, in the order that is law ----

const drawGround = (ctx: CanvasRenderingContext2D, vp: Viewport): void => {
	ctx.fillStyle = PALETTE.field;
	ctx.fillRect(0, 0, vp.width, vp.height);
};

const drawRings = (ctx: CanvasRenderingContext2D, vp: Viewport): void => {
	ctx.strokeStyle = PALETTE.ringFaint;
	ctx.lineWidth = Tokens.ring.widthPx;
	for (const radiusWorld of ARENA.guideRings) {
		ctx.beginPath();
		ctx.arc(vp.cx, vp.cy, len(vp, radiusWorld), 0, Math.PI * 2);
		ctx.stroke();
	}
	// The spawn rim.
	ctx.setLineDash(Tokens.ring.rimDash);
	ctx.strokeStyle = PALETTE.ring;
	ctx.lineWidth = Tokens.ring.rimWidthPx;
	ctx.beginPath();
	ctx.arc(vp.cx, vp.cy, len(vp, ARENA.radius), 0, Math.PI * 2);
	ctx.stroke();
	ctx.setLineDash([]);
};

const drawCorePool = (
	ctx: CanvasRenderingContext2D,
	vp: Viewport,
	sprites: Sprites,
	band: Band,
	dim: number,
	now: number,
	reduced: boolean,
): void => {
	const token = Tokens.light.corePool;
	let alpha = BAND_CORE_ALPHA[band];
	if (band === "danger" && !reduced) {
		// Guttering: a deterministic two-sine flicker — a curve of the
		// injected clock, never random.
		const flicker =
			0.5 +
			0.5 *
				Math.sin(now * token.gutterRate1) *
				Math.sin(now * token.gutterRate2 + 1.3);
		alpha *= 1 - token.gutterDepth * flicker;
	}
	alpha *= dim;
	if (alpha <= 0.01) return;
	const r = len(vp, token.radiusWorld);
	ctx.globalCompositeOperation = "lighter";
	ctx.globalAlpha = alpha;
	ctx.drawImage(sprites.get("core"), vp.cx - r, vp.cy - r, r * 2, r * 2);
	ctx.globalAlpha = 1;
	ctx.globalCompositeOperation = "source-over";
};

const drawRimPool = (
	ctx: CanvasRenderingContext2D,
	vp: Viewport,
	sprites: Sprites,
): void => {
	// 019 P6.1: the spawn pressure read retired with the spawn timer —
	// the rim pool paints at its base alpha; the wave's timing reads live
	// on the board (the slot marks), not in the arena light.
	const alpha = Tokens.light.rimPool.alpha;
	if (alpha <= 0.01) return;
	const r = len(vp, ARENA.radius) * 1.12;
	ctx.globalCompositeOperation = "lighter";
	ctx.globalAlpha = alpha;
	ctx.drawImage(sprites.get("rim"), vp.cx - r, vp.cy - r, r * 2, r * 2);
	ctx.globalAlpha = 1;
	ctx.globalCompositeOperation = "source-over";
};

/** The beam fade fraction at `now`, from the arena's appearance map. */
const beamAge = (
	beam: { key: string; ttl: number },
	beamSeen: ReadonlyMap<string, number>,
	now: number,
): number => {
	const seenAt = beamSeen.get(beam.key) ?? now;
	const fadeMs = Math.max(Tokens.beam.fadeMinMs, beam.ttl * RUST.tickMs);
	return (now - seenAt) / fadeMs;
};

const drawBeamPools = (
	ctx: CanvasRenderingContext2D,
	vp: Viewport,
	sprites: Sprites,
	frame: Frame,
	beamSeen: ReadonlyMap<string, number>,
	now: number,
): void => {
	ctx.globalCompositeOperation = "lighter";
	ctx.lineCap = "round";
	for (const beam of frame.beams) {
		const age = beamAge(beam, beamSeen, now);
		if (age >= 1) continue;
		const x1 = toScreenX(vp, beam.x1);
		const y1 = toScreenY(vp, beam.y1);
		const x2 = toScreenX(vp, beam.x2);
		const y2 = toScreenY(vp, beam.y2);
		const stretch = Math.hypot(x2 - x1, y2 - y1);
		const width = Math.max(Tokens.minGlyphPx / 2, GLYPH.beamW * vp.scale * 4);
		const pool = width * Tokens.light.beamPool.widthMult;
		ctx.save();
		ctx.translate((x1 + x2) / 2, (y1 + y2) / 2);
		ctx.rotate(Math.atan2(y2 - y1, x2 - x1));
		ctx.globalAlpha = Tokens.light.beamPool.alpha * CURVES.linear(age);
		ctx.drawImage(sprites.get("beam"), -stretch / 2, -pool / 2, stretch, pool);
		ctx.restore();
	}
	ctx.lineCap = "butt";
	ctx.globalAlpha = 1;
	ctx.globalCompositeOperation = "source-over";
};

const drawTracers = (
	ctx: CanvasRenderingContext2D,
	vp: Viewport,
	frame: Frame,
	fx: Fx,
	input: PaintInput,
): void => {
	// Beams: the tracers themselves, fading over the service ttl budget —
	// motion strokes, amber-dim (R46).
	ctx.lineCap = "round";
	for (const beam of frame.beams) {
		const age = beamAge(beam, fx.beamSeen(), input.now);
		if (age >= 1) continue;
		ctx.globalAlpha = CURVES.linear(age) * Tokens.beam.alpha;
		const beamOwner = input.towers.find(
			(t) => beam.tower !== undefined && t.key === `towers:${beam.tower}`,
		);
		ctx.strokeStyle =
			towerSkinColour(
				(beamOwner?.cosmetics ?? DEFAULT_COSMETICS).tower,
			) ?? PALETTE.accentDim;
		ctx.lineWidth = Math.max(Tokens.minGlyphPx / 2, GLYPH.beamW * vp.scale * 4);
		ctx.beginPath();
		ctx.moveTo(toScreenX(vp, beam.x1), toScreenY(vp, beam.y1));
		ctx.lineTo(toScreenX(vp, beam.x2), toScreenY(vp, beam.y2));
		ctx.stroke();
	}
	ctx.lineCap = "butt";
	ctx.globalAlpha = 1;

	// The compact profile drops the ribbons and the approach trails
	// (008 P9); the beam tracers stay.
	if (input.profile !== "compact") {
		// Projectile ribbons: the last rendered positions (D6), tapering —
		// motion strokes, on the amber-dim budget (R46).
		for (const history of fx.ribbons().values()) {
			const head = history.points[history.points.length - 1];
			if (head === undefined || history.points.length < 2) continue;
			strokeTrail(
				ctx,
				vp,
				history,
				PALETTE.accentDim,
				Tokens.ribbon.headAlpha,
				Tokens.ribbon.tailAlpha,
				Tokens.ribbon.widthPx,
			);
		}

		// The enemy approach trail: inside the final-approach ring — the
		// trail half of "about to hit". The speed gate reads motion, not
		// history age. A motion stroke: amber-dim (R46), never a second
		// hue.
		for (const history of fx.trails().values()) {
			const points = history.points;
			const first = points[0];
			const last = points[points.length - 1];
			if (first === undefined || last === undefined || points.length < 2)
				continue;
			const span = last.at - first.at;
			if (span <= 0) continue;
			const speed =
				(Math.hypot(last.x - first.x, last.y - first.y) / span) * 1000;
			if (speed < Tokens.enemyTrail.minSpeed) continue;
			strokeTrail(
				ctx,
				vp,
				history,
				PALETTE.accentDim,
				Tokens.enemyTrail.headAlpha,
				Tokens.enemyTrail.tailAlpha,
				Tokens.enemyTrail.widthPx,
			);
		}
	}
};

/** The four archetype faces (024 D7): chaser triangle, swarm fork, tank
 *  hexagon, shield ring. State is a shape; the face carries no second hue. */
const drawEnemyFace = (
	ctx: CanvasRenderingContext2D,
	shape: string,
	sx: number,
	sy: number,
	r: number,
	angle: number,
): void => {
	const cos = Math.cos(angle);
	const sin = Math.sin(angle);
	const px = -sin;
	const py = cos;
	const at = (forward: number, side: number): [number, number] => [
		sx + cos * forward + px * side,
		sy + sin * forward + py * side,
	];
	ctx.beginPath();
	switch (shape) {
		case "swarm": {
			// The fork: three tines and a crossbar — the deck's trident
			// (Pie.tsx `M-7 -10 L-7 2 M0 -12 L0 2 M7 -10 L7 2 M-8 -3 L8 -3`),
			// scaled to the glyph's radius. Multiplicity reads as many tines,
			// never as a second heading arrow.
			const u = r / 30;
			for (const side of [-7, 0, 7]) {
				const from = at(-10 * u, side * u);
				const to = at(2 * u, side * u);
				ctx.moveTo(from[0], from[1]);
				ctx.lineTo(to[0], to[1]);
			}
			const barLeft = at(-3 * u, -8 * u);
			const barRight = at(-3 * u, 8 * u);
			ctx.moveTo(barLeft[0], barLeft[1]);
			ctx.lineTo(barRight[0], barRight[1]);
			break;
		}
		case "tank": {
			for (let i = 0; i < 6; i += 1) {
				const a = (i / 6) * Math.PI * 2;
				const x = sx + Math.cos(a) * r * 0.95;
				const y = sy + Math.sin(a) * r * 0.95;
				if (i === 0) ctx.moveTo(x, y);
				else ctx.lineTo(x, y);
			}
			ctx.closePath();
			break;
		}
		case "shield": {
			ctx.arc(sx, sy, r * 0.9, 0, Math.PI * 2);
			break;
		}
		default: {
			const apex = at(r, 0);
			const left = at(-r * 0.8, -r * 0.85);
			const right = at(-r * 0.8, r * 0.85);
			ctx.moveTo(apex[0], apex[1]);
			ctx.lineTo(left[0], left[1]);
			ctx.lineTo(right[0], right[1]);
			ctx.closePath();
		}
	}
};

const drawEnemy = (
	ctx: CanvasRenderingContext2D,
	vp: Viewport,
	entity: Frame["entities"][number],
	bearing: Bearing | undefined,
): void => {
	const sx = toScreenX(vp, entity.x);
	const sy = toScreenY(vp, entity.y);
	const r = glyphRadius(vp, entity.glyph.radius);
	// The heading nose: along the velocity; at rest it aims at the core
	// (the bearing map carries the rest fallback).
	const angle = bearing !== undefined ? screenAngle(bearing) : 0;
	const shape = entity.glyph.shape;

	// The body: one shape per archetype, one hue per role. Damage never
	// recolors the face (024 D7: state is a shape, never a second hue).
	// A carrier's face is its modifier's data tint (027 D9/R35) — resolved
	// through the row's pool index and the snapshot's pool, never a
	// constant: a colour wash over the authored glyph, never a shape
	// change (the shield keeps its double outline).
	const tint = bossAt(entity.glyph.boss)?.tint ?? null;
	if (shape === "shield") {
		// The body fills like every glyph; the double outline hugs the
		// face — the outline mechanism carries the distinction (027 R49's
		// resolution of the DESIGN :153/:270 contradiction). A hollow
		// ring reads as a floating second object; the filled face with
		// its two attached strokes reads as one glyph.
		ctx.fillStyle = tint ?? PALETTE.shield;
		drawEnemyFace(ctx, shape, sx, sy, r, angle);
		ctx.fill();
		ctx.strokeStyle = tint ?? PALETTE.shield;
		ctx.lineWidth = Tokens.shield.innerPx;
		drawEnemyFace(ctx, shape, sx, sy, r + Tokens.shield.gapPx, angle);
		ctx.stroke();
		ctx.lineWidth = Tokens.shield.outerPx;
		drawEnemyFace(ctx, shape, sx, sy, r + Tokens.shield.gapPx * 2, angle);
		ctx.stroke();
	} else if (shape === "swarm") {
		ctx.strokeStyle = tint ?? PALETTE.fg;
		ctx.lineWidth = 2.5;
		drawEnemyFace(ctx, shape, sx, sy, r, angle);
		ctx.stroke();
	} else {
		ctx.fillStyle = tint ?? PALETTE.fg;
		drawEnemyFace(ctx, shape, sx, sy, r, angle);
		ctx.fill();
		ctx.strokeStyle = PALETTE.bg;
		ctx.lineWidth = Tokens.bodyOutlinePx;
		drawEnemyFace(ctx, shape, sx, sy, r, angle);
		ctx.stroke();
	}

	// The closing band (the one granted glyph-side encoding): a hostile
	// MOVING toward the core — aiming within the token angle, inside the
	// final-approach ring, above the speed floor — reads a warn-tinted,
	// slightly lengthened nose tick. Service movement is purely radial, so
	// the angle alone is vacuous; the speed and ring gates make it parse
	// (008 P8.6 retune 5).
	let closing = false;
	if (bearing !== undefined) {
		const length = Math.hypot(bearing.dx, bearing.dy);
		if (length > EPSILON) {
			const ux = bearing.dx / length;
			const uy = bearing.dy / length;
			const toCore = Math.hypot(entity.x, entity.y);
			const aims =
				toCore > EPSILON
					? (ux * -entity.x + uy * -entity.y) / toCore >=
						Math.cos(Tokens.closing.angleRad)
					: false;
			closing =
				aims &&
				toCore <= Tokens.enemyTrail.ring &&
				bearing.speed >= Tokens.closing.minSpeed;
		}
	}
	const noseLength =
		Tokens.nose.length * (closing ? Tokens.closing.lengthMult : 1);
	ctx.strokeStyle = closing
		? mixHex(PALETTE.fg, PALETTE.warn, Tokens.closing.tint)
		: PALETTE.fg;
	ctx.lineWidth = Tokens.nose.widthPx;
	ctx.beginPath();
	ctx.moveTo(
		sx + Math.cos(angle) * r * Tokens.nose.from,
		sy + Math.sin(angle) * r * Tokens.nose.from,
	);
	ctx.lineTo(
		sx + Math.cos(angle) * (r + noseLength),
		sy + Math.sin(angle) * (r + noseLength),
	);
	ctx.stroke();

	// The health arc: one accent arc, drawn only when damaged (024 D7).
	const maxHp = entity.glyph.maxHp > 0 ? entity.glyph.maxHp : 1;
	const frac = Math.max(0, Math.min(1, entity.glyph.hp / maxHp));
	if (frac < 1) {
		ctx.strokeStyle = PALETTE.accent;
		ctx.lineWidth = Tokens.health.widthPx;
		ctx.beginPath();
		ctx.arc(
			sx,
			sy,
			r + Tokens.health.radiusPad,
			-Math.PI / 2,
			-Math.PI / 2 + frac * Math.PI * 2,
		);
		ctx.stroke();
	}
};

const drawTower = (
	ctx: CanvasRenderingContext2D,
	vp: Viewport,
	input: PaintInput,
	fx: Fx,
	tower: {
		key: string;
		program: "live" | "staged" | "idle";
		heading: number;
		weapon: string;
		colour: string | null;
		cosmetics?: Cosmetics;
	},
	heat: number,
): void => {
	const entity = input.frame.entities.find(
		(e) => e.key === tower.key && e.kind === "tower",
	);
	if (entity === undefined) return;
	const sx = toScreenX(vp, entity.x);
	const sy = toScreenY(vp, entity.y);
	const half = Math.max(Tokens.minGlyphPx, len(vp, GLYPH.towerHalf));
	const idle = tower.program === "idle";
	const staged = tower.program === "staged";
	const swap = fx.marks.swapHeat(tower.key, input.now, input.reduced);
	const swapping = fx.marks.swapping(tower.key, input.now);

	// The wave family's cone: the live weapon read, synthesized from the
	// tower row (the client does not subscribe to shots). Short range,
	// wide fan; the plate sits on top of the origin.
	if (!idle && tower.weapon === "wave") {
		const needle = -((tower.heading * Math.PI) / 180);
		const range = len(vp, 220);
		ctx.globalAlpha = 0.16;
		ctx.fillStyle = PALETTE.accent;
		ctx.beginPath();
		ctx.moveTo(sx, sy);
		ctx.arc(sx, sy, range, needle - 0.42, needle + 0.42);
		ctx.closePath();
		ctx.fill();
		ctx.globalAlpha = 0.42;
		ctx.strokeStyle = PALETTE.accent;
		ctx.lineWidth = Math.max(Tokens.minGlyphPx / 2, 1);
		ctx.beginPath();
		ctx.moveTo(sx, sy);
		ctx.arc(sx, sy, range, needle - 0.42, needle + 0.42);
		ctx.closePath();
		ctx.stroke();
	}

	// The plate (R46): hollow while staged/idle — the ring fill, idle at
	// low alpha, staged outlined amber (the swap beat keeps it) — and
	// FILLED with the owner's minted hue when live: the ownership read at
	// TV distance. The stroke stays the core's ivory-steel on a live
	// tower; the hue is the fill, the shape stays the state.
	ctx.globalAlpha = idle ? Tokens.tower.idleAlpha : 1;
	ctx.fillStyle =
		tower.program === "live" && tower.colour !== null
			? tower.colour
			: PALETTE.ring;
	ctx.strokeStyle = staged || swapping ? PALETTE.accent : PALETTE.core;
	ctx.lineWidth = staged
		? Tokens.tower.strokeStagedPx
		: Tokens.tower.strokeLivePx;
	roundRectPath(
		ctx,
		sx - half,
		sy - half,
		half * 2,
		half * 2,
		Tokens.tower.radiusPx,
	);
	ctx.fill();
	ctx.stroke();

	// The Module's tower skin: a thin outer ring in the skin hue, over the
	// owner's fill — the cosmetic never replaces the ownership read.
	const skin = towerSkinColour((tower.cosmetics ?? DEFAULT_COSMETICS).tower);
	if (skin !== null && !idle) {
		ctx.globalAlpha = 0.9;
		ctx.strokeStyle = skin;
		ctx.lineWidth = Math.max(Tokens.minGlyphPx / 2, 1.5);
		ctx.beginPath();
		ctx.arc(sx, sy, half + 4, 0, Math.PI * 2);
		ctx.stroke();
	}

	// The staged breathing pulse: the visible beat that a swap is staged.
	if (staged && !input.reduced) {
		const t = (input.now % Tokens.tower.pulseMs) / Tokens.tower.pulseMs;
		const a = CURVES.out(t);
		ctx.strokeStyle = PALETTE.accent;
		ctx.globalAlpha = (1 - a) * Tokens.tower.pulseAlpha;
		ctx.lineWidth = Tokens.tower.strokeStagedPx;
		ctx.beginPath();
		ctx.arc(
			sx,
			sy,
			half + Tokens.tower.pulsePad + Tokens.tower.pulseRadius * a,
			0,
			Math.PI * 2,
		);
		ctx.stroke();
	}

	// The heading needle — brighter while the swap beat burns.
	const needleAngle = -((tower.heading * Math.PI) / 180);
	ctx.strokeStyle = PALETTE.accent;
	ctx.globalAlpha = idle
		? Tokens.tower.idleAlpha
		: Math.min(
				1,
				Tokens.tower.needleAlpha + swap * 0.3 + heat * Tokens.tower.heatGlow,
			);
	ctx.lineWidth = Tokens.tower.needlePx;
	ctx.beginPath();
	ctx.moveTo(sx, sy);
	ctx.lineTo(
		sx + Math.cos(needleAngle) * (half + Tokens.tower.needleLen),
		sy + Math.sin(needleAngle) * (half + Tokens.tower.needleLen),
	);
	ctx.stroke();

	// The occupancy pip: small amber, alpha = the decayed beam heat
	// (sampled at the D7 cadence by the composer — the painter only reads).
	if (!idle && heat > 0.01) {
		ctx.globalAlpha = heat;
		ctx.fillStyle = PALETTE.accent;
		ctx.beginPath();
		ctx.arc(
			sx,
			sy - half - Tokens.occupancy.pipPx * 1.5,
			Tokens.occupancy.pipPx,
			0,
			Math.PI * 2,
		);
		ctx.fill();
	}

	ctx.globalAlpha = 1;
};

const drawCore = (
	ctx: CanvasRenderingContext2D,
	vp: Viewport,
	health: number,
	pulse: number,
): void => {
	const r = len(vp, ARENA.coreRadius);
	ctx.fillStyle = PALETTE.bg;
	ctx.strokeStyle = PALETTE.core;
	ctx.lineWidth = Tokens.coreStrokePx;
	ctx.beginPath();
	ctx.arc(vp.cx, vp.cy, r, 0, Math.PI * 2);
	ctx.fill();
	ctx.stroke();

	// The crust (024 D7): the pie deck's scalloped edge and slice lines,
	// baked into the core's own pool. Symbols, never food illustration:
	// every state on the field is a shape.
	const crustOuter = r * (47 / 62);
	const crustInner = r * (42 / 62);
	ctx.beginPath();
	for (let i = 0; i < 32; i += 1) {
		const a = (i / 32) * Math.PI * 2 - Math.PI / 2;
		const radius = i % 2 === 0 ? crustOuter : crustInner;
		const x = vp.cx + Math.cos(a) * radius;
		const y = vp.cy + Math.sin(a) * radius;
		if (i === 0) ctx.moveTo(x, y);
		else ctx.lineTo(x, y);
	}
	ctx.closePath();
	ctx.fillStyle = PALETTE.surface;
	ctx.fill();
	ctx.strokeStyle = PALETTE.fg;
	ctx.lineWidth = 2;
	ctx.stroke();
	ctx.strokeStyle = PALETTE.ring;
	ctx.lineWidth = 1;
	for (let i = 0; i < 6; i += 1) {
		const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
		ctx.beginPath();
		ctx.moveTo(vp.cx, vp.cy);
		ctx.lineTo(
			vp.cx + Math.cos(a) * r * (44 / 62),
			vp.cy + Math.sin(a) * r * (44 / 62),
		);
		ctx.stroke();
	}
	ctx.beginPath();
	ctx.arc(vp.cx, vp.cy, Math.max(2, r * (4 / 62)), 0, Math.PI * 2);
	ctx.fillStyle = PALETTE.ring;
	ctx.fill();

	// The health arc: the anchor's own ring depletes as the core takes
	// hits, banded by the ONE threshold system (calm core-steel, warn
	// amber-deep, danger danger).
	const frac = Math.max(0, Math.min(1, health / RUST.healthMax));
	ctx.strokeStyle = BAND_ARC_COLOR[bandOf(health)];
	ctx.lineWidth = GLYPH.coreRingW;
	ctx.beginPath();
	ctx.arc(
		vp.cx,
		vp.cy,
		r + GLYPH.coreRingW,
		-Math.PI / 2,
		-Math.PI / 2 + frac * Math.PI * 2,
	);
	ctx.stroke();

	// The leak beat's danger pulse: an expanding danger ring from the core.
	if (pulse > 0) {
		ctx.strokeStyle = PALETTE.danger;
		ctx.globalAlpha = pulse * 0.8;
		ctx.lineWidth = GLYPH.coreRingW;
		ctx.beginPath();
		ctx.arc(
			vp.cx,
			vp.cy,
			r + GLYPH.coreRingW + (1 - pulse) * len(vp, Tokens.leak.pulseRadius),
			0,
			Math.PI * 2,
		);
		ctx.stroke();
		ctx.globalAlpha = 1;
	}
};

/** The room's pick: one ivory circle around the body the viewer answers
 *  (a tower plate or an enemy glyph) — chrome, not the amber signal. */
const drawSelection = (
	ctx: CanvasRenderingContext2D,
	vp: Viewport,
	input: PaintInput,
): void => {
	if (input.selected === null || input.selected === undefined) return;
	const entity = input.frame.entities.find((e) => e.key === input.selected);
	if (entity === undefined || entity.kind === "projectile") return;
	const radius =
		entity.kind === "tower"
			? Math.max(Tokens.minGlyphPx, len(vp, GLYPH.towerHalf)) +
				Tokens.selection.padPx
			: glyphRadius(vp, entity.glyph.radius) + Tokens.selection.padPx;
	ctx.globalAlpha = Tokens.selection.alpha;
	ctx.strokeStyle = PALETTE.fg;
	ctx.lineWidth = Tokens.selection.widthPx;
	ctx.beginPath();
	ctx.arc(
		toScreenX(vp, entity.x),
		toScreenY(vp, entity.y),
		radius,
		0,
		Math.PI * 2,
	);
	ctx.stroke();
	ctx.globalAlpha = 1;
};

const drawMarks = (
	ctx: CanvasRenderingContext2D,
	vp: Viewport,
	fx: Fx,
	input: PaintInput,
): void => {
	// Spawn pulses ride the rim outward from where the enemy stood.
	// Reduced motion: the settled frame, held (no animation) — out(1) is
	// fully visible, unlike the empty first frame (P8.6 retune 10).
	for (const pulse of fx.marks.pulses()) {
		const t = input.reduced
			? 1
			: Math.min(1, (input.now - pulse.born) / Tokens.spawnPulse.ms);
		const a = CURVES.out(t);
		ctx.strokeStyle = PALETTE.accentDim;
		ctx.globalAlpha = a * Tokens.spawnPulse.alpha;
		ctx.lineWidth = Tokens.mark.ringPx;
		ctx.beginPath();
		ctx.arc(
			toScreenX(vp, pulse.x),
			toScreenY(vp, pulse.y),
			Math.max(
				Tokens.minGlyphPx,
				len(vp, Tokens.spawnPulse.inner + Tokens.spawnPulse.outer * (1 - a)),
			),
			0,
			Math.PI * 2,
		);
		ctx.stroke();
		ctx.globalAlpha = 1;
	}

	// Kill marks: the carried ring + cross, floored at the glyph floor
	// (W16). Neutral marks (the ambiguity rule) draw without any light —
	// the light layer simply never received them. The compact profile
	// drops them (008 P9) — the marks stay ingested; only this layer is
	// skipped.
	if (input.profile !== "compact") {
		for (const burst of fx.marks.bursts()) {
			const t = input.reduced
				? 1
				: Math.min(1, (input.now - burst.born) / Tokens.burst.ms);
			const a = CURVES.out(t);
			const sx = toScreenX(vp, burst.x);
			const sy = toScreenY(vp, burst.y);
			ctx.globalAlpha = a;
			ctx.strokeStyle = PALETTE.accent;
			ctx.lineWidth = Tokens.mark.ringPx;
			ctx.beginPath();
			ctx.arc(
				sx,
				sy,
				Math.max(
					Tokens.minGlyphPx,
					len(vp, Tokens.burst.inner + Tokens.burst.outer * (1 - a)),
				),
				0,
				Math.PI * 2,
			);
			ctx.stroke();
			ctx.lineWidth = Tokens.mark.crossPx;
			const d = Math.max(Tokens.minGlyphPx, len(vp, Tokens.burst.cross * a));
			ctx.beginPath();
			ctx.moveTo(sx - d, sy - d);
			ctx.lineTo(sx + d, sy + d);
			ctx.moveTo(sx + d, sy - d);
			ctx.lineTo(sx - d, sy + d);
			ctx.stroke();
			ctx.globalAlpha = 1;
		}

		// The particles draw last in the marks layer: sparks, spray,
		// shards, dust — the impact feedback lives on top of the field.
		fx.particles.draw(ctx, vp, input.now);
	}
};

const drawVignette = (
	ctx: CanvasRenderingContext2D,
	vp: Viewport,
	sprites: Sprites,
	fx: Fx,
	band: Band,
	now: number,
): void => {
	const width = Math.round(vp.width);
	const height = Math.round(vp.height);
	// The static falloff: painted every frame from one baked sprite — a
	// state, never animating at rest.
	ctx.drawImage(sprites.vignette.get(width, height, band === "danger"), 0, 0);
	// The kick: one clamped pulse on a leak or a health fall.
	const kick = fx.marks.kickAlpha(now);
	if (kick > 0) {
		ctx.globalAlpha = kick;
		ctx.drawImage(sprites.vignette.get(width, height, true), 0, 0);
		ctx.globalAlpha = 1;
	}
};

/** The whole frame, in the order that is law. */
export const paint = (
	ctx: CanvasRenderingContext2D,
	sprites: Sprites,
	fx: Fx,
	input: PaintInput,
): void => {
	const band = bandOf(input.health);
	const occupancy = fx.occupancy();
	// The compact miniature (008 P9) drops the light pools and the
	// vignette; the pool-dim beat reads only the dropped core pool.
	const compact = input.profile === "compact";
	const leak = fx.marks.leak(input.now);
	const pulseT =
		leak !== null && input.now < leak.pulseUntil
			? 1 -
				CURVES.out(
					(input.now - (leak.pulseUntil - Tokens.leak.pulseMs)) /
						Tokens.leak.pulseMs,
				)
			: 0;

	drawGround(ctx, input.vp);
	drawRings(ctx, input.vp);

	// Light: the core's warm pool, the rim pool, the beam pools, then the
	// pooled flashes — all before any glyph (light never paints over one,
	// never reduces its contrast). The compact profile drops the light
	// pools (008 P9) but keeps the spawn rim's base pool — the rim pool is
	// that keep (008 R15a); its pressure brightening retired with the
	// spawn timer (019 P6.1).
	if (compact) {
		drawRimPool(ctx, input.vp, sprites);
	} else {
		// The core pool dims for a beat, easing back to full over the token.
		const dim =
			leak !== null && input.now < leak.dimUntil
				? (() => {
						const age = input.now - (leak.dimUntil - Tokens.leak.dimMs);
						const t = Math.min(1, Math.max(0, age / Tokens.leak.dimMs));
						return (
							Tokens.leak.dimFloor + (1 - Tokens.leak.dimFloor) * CURVES.out(t)
						);
					})()
				: 1;
		drawCorePool(ctx, input.vp, sprites, band, dim, input.now, input.reduced);
		drawRimPool(ctx, input.vp, sprites);
		drawBeamPools(
			ctx,
			input.vp,
			sprites,
			input.frame,
			fx.beamSeen(),
			input.now,
		);
		fx.lights.draw(ctx, input.vp, sprites, input.now);
	}

	drawTracers(ctx, input.vp, input.frame, fx, input);

	// Glyphs: projectiles → enemies → towers → core. Projectiles are
	// motion — the amber-dim budget (R46); bright amber stays signal.
	for (const entity of input.frame.entities) {
		if (entity.kind !== "projectile") continue;
		const isShell = entity.glyph.shape === "shell";
		const owner = input.towers.find(
			(t) => entity.tower !== undefined && t.key === `towers:${entity.tower}`,
		);
		const cosmetics = owner?.cosmetics ?? DEFAULT_COSMETICS;
		const skin = towerSkinColour(cosmetics.tower);
		const style = cosmetics.projectile;
		const x = toScreenX(input.vp, entity.x);
		const y = toScreenY(input.vp, entity.y);
		const r = Math.max(
			Tokens.minGlyphPx / 2,
			len(input.vp, isShell ? GLYPH.shell : GLYPH.bolt),
		);
		ctx.fillStyle = skin ?? PALETTE.accentDim;
		ctx.strokeStyle = skin ?? PALETTE.accentDim;
		if (style === "spark") {
			ctx.lineWidth = Math.max(1, r * 0.6);
			ctx.beginPath();
			ctx.moveTo(x - r * 1.6, y);
			ctx.lineTo(x + r * 1.6, y);
			ctx.moveTo(x, y - r * 1.6);
			ctx.lineTo(x, y + r * 1.6);
			ctx.stroke();
		} else if (style === "comet") {
			ctx.globalAlpha = 0.5;
			ctx.beginPath();
			ctx.arc(x - r * 1.8, y + r * 0.8, r * 0.7, 0, Math.PI * 2);
			ctx.fill();
			ctx.globalAlpha = 1;
			ctx.beginPath();
			ctx.arc(x, y, r, 0, Math.PI * 2);
			ctx.fill();
		} else {
			ctx.beginPath();
			ctx.arc(x, y, r, 0, Math.PI * 2);
			ctx.fill();
		}
	}
	for (const entity of input.frame.entities) {
		if (entity.kind !== "enemy") continue;
		drawEnemy(ctx, input.vp, entity, input.bearings.get(entity.key));
	}
	for (const tower of input.towers) {
		drawTower(ctx, input.vp, input, fx, tower, occupancy.get(tower.key) ?? 0);
	}
	drawCore(ctx, input.vp, input.health, pulseT);
	drawSelection(ctx, input.vp, input);

	drawMarks(ctx, input.vp, fx, input);
	if (!compact) drawVignette(ctx, input.vp, sprites, fx, band, input.now);
};

// The composer's trail history, re-typed here for the painter's inputs.
export type { TrailHistory } from "./fx/fx";
