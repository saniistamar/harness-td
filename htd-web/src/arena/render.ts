// The arena painter (008 P8.2): the tarmac window, drawn in the paint
// order that is law — ground → rings → light → tracers → glyphs → marks —
// so light never paints over a glyph and never reduces its contrast. The
// carried glyph encoding (008 D8, the contract) draws here: archetype as
// vertex count, the heading nose tick, health as arc length with a damage
// hue, the shield's double outline, the 6 px size floor, module plates,
// and the one granted addition — the closing band. Everything reads the
// tokens; nothing here carries a magic number.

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
import { traceHitbox } from "./hitbox";
import { len, toScreenX, toScreenY, type Viewport } from "./viewport";

/** Floating-point guard only — never a drawn size. */
const EPSILON = 1e-6;

/** The tower's integrity band, off the ONE threshold system (W1). */
export type Band = "calm" | "warn" | "danger";

export const bandOf = (integrity: number): Band => {
	const frac = integrity / RUST.integrityMax;
	if (frac <= WARNING.danger / 100) return "danger";
	if (frac <= WARNING.warn / 100) return "warn";
	return "calm";
};

/** What the painter needs per frame beyond the projection: the world
 *  singleton reads, the module program states, and the bearing map. The
 *  occupancy heat, the beam appearances, and the marks all read from the
 *  composer the loop steps. Positions all come from the frame (D6). */
export interface PaintInput {
	readonly vp: Viewport;
	readonly frame: Frame;
	readonly integrity: number;
	readonly bearings: ReadonlyMap<string, Bearing>;
	readonly modules: ReadonlyArray<{
		readonly key: string;
		readonly program: "live" | "staged" | "idle";
		readonly heading: number;
		readonly weapon: string;
	}>;
	readonly placing: boolean;
	readonly reduced: boolean;
	readonly now: number;
	/** Which profile paints: the compact miniature skips the dropped
	 *  layers (008 P9) — the light pools, the tracers' ribbons and
	 *  approach trails, the kill marks, the particles, the vignette, and
	 *  the kick. Everything else paints unchanged in both. */
	readonly profile: "stage" | "compact";
}

const BAND_TOWER_ALPHA = {
	calm: Tokens.light.towerPool.calm,
	warn: Tokens.light.towerPool.warn,
	danger: Tokens.light.towerPool.danger,
} as const;

const BAND_ARC_COLOR = {
	calm: PALETTE.tower,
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

const drawRings = (
	ctx: CanvasRenderingContext2D,
	vp: Viewport,
	placing: boolean,
): void => {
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
	if (placing) {
		// The placement guide: bold dashed ring at the place ring (W12).
		ctx.setLineDash(Tokens.placeGuide.dash);
		ctx.strokeStyle = PALETTE.accent;
		ctx.globalAlpha = Tokens.placeGuide.alpha;
		ctx.lineWidth = Tokens.placeGuide.widthPx;
		ctx.beginPath();
		ctx.arc(vp.cx, vp.cy, len(vp, ARENA.placeRing), 0, Math.PI * 2);
		ctx.stroke();
		ctx.setLineDash([]);
		ctx.globalAlpha = 1;
	}
};

const drawTowerPool = (
	ctx: CanvasRenderingContext2D,
	vp: Viewport,
	sprites: Sprites,
	band: Band,
	dim: number,
	now: number,
	reduced: boolean,
): void => {
	const token = Tokens.light.towerPool;
	let alpha = BAND_TOWER_ALPHA[band];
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
	ctx.drawImage(sprites.get("tower"), vp.cx - r, vp.cy - r, r * 2, r * 2);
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
	occupancyHeat: ReadonlyMap<string, number>,
): void => {
	// Beams: the tracers themselves, fading over the server ttl budget.
	ctx.lineCap = "round";
	for (const beam of frame.beams) {
		const age = beamAge(beam, fx.beamSeen(), input.now);
		if (age >= 1) continue;
		ctx.globalAlpha = CURVES.linear(age) * Tokens.beam.alpha;
		ctx.strokeStyle = PALETTE.accent;
		ctx.lineWidth = Math.max(Tokens.minGlyphPx / 2, GLYPH.beamW * vp.scale * 4);
		ctx.beginPath();
		ctx.moveTo(toScreenX(vp, beam.x1), toScreenY(vp, beam.y1));
		ctx.lineTo(toScreenX(vp, beam.x2), toScreenY(vp, beam.y2));
		ctx.stroke();
	}
	ctx.lineCap = "butt";
	ctx.globalAlpha = 1;

	// The compact profile drops the ribbons and the approach trails
	// (008 P9); the beam tracers and the target dashes above stay.
	if (input.profile !== "compact") {
		// Projectile ribbons: the last rendered positions (D6), tapering;
		// shell amber-deep, bolt amber.
		for (const [key, history] of fx.ribbons()) {
			const head = history.points[history.points.length - 1];
			if (head === undefined || history.points.length < 2) continue;
			const entity = frame.entities.find(
				(e) => e.key === key && e.kind === "projectile",
			);
			const deep = entity?.glyph.shape === "shell";
			strokeTrail(
				ctx,
				vp,
				history,
				deep ? PALETTE.warn : PALETTE.accent,
				Tokens.ribbon.headAlpha,
				Tokens.ribbon.tailAlpha,
				Tokens.ribbon.widthPx,
			);
		}

		// The enemy approach trail: inside the final-approach ring, tinted
		// toward danger — the trail half of "about to hit". The speed gate
		// reads motion, not history age.
		const tint = mixHex(
			PALETTE.accent,
			PALETTE.danger,
			Tokens.enemyTrail.dangerMix,
		);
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
				tint,
				Tokens.enemyTrail.headAlpha,
				Tokens.enemyTrail.tailAlpha,
				Tokens.enemyTrail.widthPx,
			);
		}
	}

	// Target dashes: module → selected enemy at rendered positions; the
	// alpha rides the occupancy heat and flashes on the hot-swap beat (W11).
	for (const line of frame.targetLines) {
		const heat = occupancyHeat.get(line.moduleKey) ?? 0;
		const swap = fx.marks.swapHeat(line.moduleKey, input.now, input.reduced);
		const alpha = Math.min(
			1,
			Tokens.target.alpha + heat * (1 - Tokens.target.alpha) + swap,
		);
		ctx.globalAlpha = alpha;
		ctx.strokeStyle = PALETTE.accent;
		ctx.lineWidth = Tokens.target.widthPx + swap * Tokens.swap.dashBoostPx;
		ctx.setLineDash(Tokens.target.dash);
		ctx.beginPath();
		ctx.moveTo(toScreenX(vp, line.from.x), toScreenY(vp, line.from.y));
		ctx.lineTo(toScreenX(vp, line.to.x), toScreenY(vp, line.to.y));
		ctx.stroke();
		ctx.setLineDash([]);
		ctx.globalAlpha = 1;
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
	// The heading nose: along the velocity; at rest it aims at the tower
	// (the bearing map carries the rest fallback).
	const angle = bearing !== undefined ? screenAngle(bearing) : 0;
	// 019 P6.6: the silhouette is the authored hitbox, scaled to the row's
	// `r` and rotated so its forward (the authored −y — the chaser's apex,
	// the shield's front arc) follows the motion.
	const drawBody = (radius: number): void => {
		traceHitbox(ctx, entity.glyph.hitbox, {
			sx,
			sy,
			radius,
			angle: angle + Math.PI / 2,
		});
	};

	// Health frac first: the body hue and the arc both read it.
	const maxHp = entity.glyph.maxHp > 0 ? entity.glyph.maxHp : 1;
	const frac = Math.max(0, Math.min(1, entity.glyph.hp / maxHp));
	const damage = 1 - frac;

	// The body: the archetype's own fill at full HP (neutral-hostile —
	// never a blanket red), shifting toward danger only as damage lands.
	const body = entity.glyph.shape === "shield" ? PALETTE.shield : PALETTE.fg;
	ctx.fillStyle = damage > 0 ? mixHex(body, PALETTE.danger, damage) : body;
	drawBody(r);
	ctx.fill();

	// The shield's double outline, in its own steel — never the tower's
	// ivory-steel.
	if (entity.glyph.shape === "shield") {
		ctx.strokeStyle = mixHex(
			PALETTE.shield,
			PALETTE.fg,
			Tokens.shield.innerMix,
		);
		ctx.lineWidth = Tokens.shield.innerPx;
		drawBody(r);
		ctx.stroke();
		ctx.strokeStyle = PALETTE.shield;
		ctx.lineWidth = Tokens.shield.outerPx;
		drawBody(r + Tokens.shield.gapPx);
		ctx.stroke();
	} else {
		ctx.strokeStyle = PALETTE.bg;
		ctx.lineWidth = Tokens.bodyOutlinePx;
		drawBody(r);
		ctx.stroke();
	}

	// The closing band (the one granted glyph-side encoding): a hostile
	// MOVING toward the tower — aiming within the token angle, inside the
	// final-approach ring, above the speed floor — reads a warn-tinted,
	// slightly lengthened nose tick. Server movement is purely radial, so
	// the angle alone is vacuous; the speed and ring gates make it parse
	// (008 P8.6 retune 5).
	let closing = false;
	if (bearing !== undefined) {
		const length = Math.hypot(bearing.dx, bearing.dy);
		if (length > EPSILON) {
			const ux = bearing.dx / length;
			const uy = bearing.dy / length;
			const toTower = Math.hypot(entity.x, entity.y);
			const aims =
				toTower > EPSILON
					? (ux * -entity.x + uy * -entity.y) / toTower >=
						Math.cos(Tokens.closing.angleRad)
					: false;
			closing =
				aims &&
				toTower <= Tokens.enemyTrail.ring &&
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

	// The health arc: full (or barely scratched) HP draws nothing — no
	// halo; warn at or below half gone; danger in the W1 danger band. The
	// arc's LENGTH carries the amount, its hue the urgency (008 P8.6
	// retune 6).
	if (frac <= Tokens.health.warnFrac) {
		ctx.strokeStyle =
			frac <= Tokens.health.dangerFrac ? PALETTE.danger : PALETTE.warn;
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

const drawModule = (
	ctx: CanvasRenderingContext2D,
	vp: Viewport,
	input: PaintInput,
	fx: Fx,
	module: {
		key: string;
		program: "live" | "staged" | "idle";
		heading: number;
		weapon: string;
	},
	heat: number,
): void => {
	const entity = input.frame.entities.find(
		(e) => e.key === module.key && e.kind === "module",
	);
	if (entity === undefined) return;
	const sx = toScreenX(vp, entity.x);
	const sy = toScreenY(vp, entity.y);
	const half = Math.max(Tokens.minGlyphPx, len(vp, GLYPH.moduleHalf));
	const idle = module.program === "idle";
	const staged = module.program === "staged";
	const swap = fx.marks.swapHeat(module.key, input.now, input.reduced);
	const swapping = fx.marks.swapping(module.key, input.now);

	// The wave family's cone: the live weapon read, synthesized from the
	// module row (the client does not subscribe to shots). Short range,
	// wide fan; the plate sits on top of the origin.
	if (!idle && module.weapon === "wave") {
		const needle = -((module.heading * Math.PI) / 180);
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

	// The plate: rounded, idle at low alpha, staged outlined amber, live
	// in the tower's ivory-steel; a swap beat keeps the amber outline.
	ctx.globalAlpha = idle ? Tokens.module.idleAlpha : 1;
	ctx.fillStyle = PALETTE.ring;
	ctx.strokeStyle = staged || swapping ? PALETTE.accent : PALETTE.tower;
	ctx.lineWidth = staged
		? Tokens.module.strokeStagedPx
		: Tokens.module.strokeLivePx;
	roundRectPath(
		ctx,
		sx - half,
		sy - half,
		half * 2,
		half * 2,
		Tokens.module.radiusPx,
	);
	ctx.fill();
	ctx.stroke();

	// The staged breathing pulse: the visible beat that a swap is staged.
	if (staged && !input.reduced) {
		const t = (input.now % Tokens.module.pulseMs) / Tokens.module.pulseMs;
		const a = CURVES.out(t);
		ctx.strokeStyle = PALETTE.accent;
		ctx.globalAlpha = (1 - a) * Tokens.module.pulseAlpha;
		ctx.lineWidth = Tokens.module.strokeStagedPx;
		ctx.beginPath();
		ctx.arc(
			sx,
			sy,
			half + Tokens.module.pulsePad + Tokens.module.pulseRadius * a,
			0,
			Math.PI * 2,
		);
		ctx.stroke();
	}

	// The heading needle — brighter while the swap beat burns.
	const needleAngle = -((module.heading * Math.PI) / 180);
	ctx.strokeStyle = PALETTE.accent;
	ctx.globalAlpha = idle
		? Tokens.module.idleAlpha
		: Math.min(
				1,
				Tokens.module.needleAlpha + swap * 0.3 + heat * Tokens.module.heatGlow,
			);
	ctx.lineWidth = Tokens.module.needlePx;
	ctx.beginPath();
	ctx.moveTo(sx, sy);
	ctx.lineTo(
		sx + Math.cos(needleAngle) * (half + Tokens.module.needleLen),
		sy + Math.sin(needleAngle) * (half + Tokens.module.needleLen),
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

const drawTower = (
	ctx: CanvasRenderingContext2D,
	vp: Viewport,
	integrity: number,
	pulse: number,
): void => {
	const r = len(vp, ARENA.towerRadius);
	ctx.fillStyle = PALETTE.bg;
	ctx.strokeStyle = PALETTE.tower;
	ctx.lineWidth = Tokens.towerStrokePx;
	ctx.beginPath();
	ctx.arc(vp.cx, vp.cy, r, 0, Math.PI * 2);
	ctx.fill();
	ctx.stroke();

	// The integrity arc: the anchor's own ring depletes as the tower takes
	// hits, banded by the ONE threshold system (calm tower-steel, warn
	// amber-deep, danger danger).
	const frac = Math.max(0, Math.min(1, integrity / RUST.integrityMax));
	ctx.strokeStyle = BAND_ARC_COLOR[bandOf(integrity)];
	ctx.lineWidth = GLYPH.towerRingW;
	ctx.beginPath();
	ctx.arc(
		vp.cx,
		vp.cy,
		r + GLYPH.towerRingW,
		-Math.PI / 2,
		-Math.PI / 2 + frac * Math.PI * 2,
	);
	ctx.stroke();

	// The leak beat's danger pulse: an expanding danger ring from the tower.
	if (pulse > 0) {
		ctx.strokeStyle = PALETTE.danger;
		ctx.globalAlpha = pulse * 0.8;
		ctx.lineWidth = GLYPH.towerRingW;
		ctx.beginPath();
		ctx.arc(
			vp.cx,
			vp.cy,
			r + GLYPH.towerRingW + (1 - pulse) * len(vp, Tokens.leak.pulseRadius),
			0,
			Math.PI * 2,
		);
		ctx.stroke();
		ctx.globalAlpha = 1;
	}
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
	// The kick: one clamped pulse on a leak or an integrity fall.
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
	const band = bandOf(input.integrity);
	const occupancy = fx.occupancy();
	// The compact miniature (008 P9) drops the light pools and the
	// vignette; the pool-dim beat reads only the dropped tower pool.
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
	drawRings(ctx, input.vp, input.placing);

	// Light: the tower's warm pool, the rim pool, the beam pools, then the
	// pooled flashes — all before any glyph (light never paints over one,
	// never reduces its contrast). The compact profile drops the light
	// pools (008 P9) but keeps the spawn rim's base pool — the rim pool is
	// that keep (008 R15a); its pressure brightening retired with the
	// spawn timer (019 P6.1).
	if (compact) {
		drawRimPool(ctx, input.vp, sprites);
	} else {
		// The tower pool dims for a beat, easing back to full over the token.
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
		drawTowerPool(ctx, input.vp, sprites, band, dim, input.now, input.reduced);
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

	drawTracers(ctx, input.vp, input.frame, fx, input, occupancy);

	// Glyphs: projectiles → enemies → modules → tower.
	for (const entity of input.frame.entities) {
		if (entity.kind !== "projectile") continue;
		const isShell = entity.glyph.shape === "shell";
		ctx.fillStyle = isShell ? PALETTE.warn : PALETTE.accent;
		ctx.beginPath();
		ctx.arc(
			toScreenX(input.vp, entity.x),
			toScreenY(input.vp, entity.y),
			Math.max(
				Tokens.minGlyphPx / 2,
				len(input.vp, isShell ? GLYPH.shell : GLYPH.bolt),
			),
			0,
			Math.PI * 2,
		);
		ctx.fill();
	}
	for (const entity of input.frame.entities) {
		if (entity.kind !== "enemy") continue;
		drawEnemy(ctx, input.vp, entity, input.bearings.get(entity.key));
	}
	for (const module of input.modules) {
		drawModule(
			ctx,
			input.vp,
			input,
			fx,
			module,
			occupancy.get(module.key) ?? 0,
		);
	}
	drawTower(ctx, input.vp, input.integrity, pulseT);

	drawMarks(ctx, input.vp, fx, input);
	if (!compact) drawVignette(ctx, input.vp, sprites, fx, band, input.now);
};

// The composer's trail history, re-typed here for the painter's inputs.
export type { TrailHistory } from "./fx/fx";
