// The authored hitbox tracer (019 P6.6): the renderer draws each enemy's
// authored SVG path (enemies.json `hitbox`) scaled to the row's `r` and
// rotated to its bearing — the silhouette IS the data. The path grammar is
// the hulls the content passes author: M/L line work, one circular A arc
// (the shield's front-arc hull), Z close. No canvas Path2D: the tracer
// emits the context calls directly, so the stubbed-context tests read the
// same calls a real canvas does.
//
// `hitboxRadius` mirrors world.rs::hitbox_radius exactly (the farthest
// M/L/A endpoint from the path origin, skipping an A command's rx ry rot
// laf sf before its endpoint — the shield's arc bulge stays inside its
// chord's circle in these hulls, so endpoints price them all): the sim
// prices the row's `r` from it, and the renderer scales the path back up
// from the same number. No second shape authority.

/** One parsed segment (absolute coordinates throughout). */
export type HitboxSegment =
	| { op: "M" | "L"; x: number; y: number }
	| {
			op: "A";
			/** The arc radius (circular hulls keep rx == ry). */
			r: number;
			/** The segment's endpoint. */
			x: number;
			y: number;
			/** The SVG large-arc and sweep flags, verbatim. */
			largeArc: boolean;
			sweep: boolean;
	  }
	| { op: "Z" };

const TOKEN_RE = /[MLAZ]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi;

/** Parse the authored hull grammar: M, L, A (rx ry rot laf sf x y), Z —
 *  absolute coordinates, comma or space separators (the grammar Rust's
 *  hitbox_radius reads). */
export function parseHitbox(path: string): HitboxSegment[] {
	const segments: HitboxSegment[] = [];
	const tokens = path.match(TOKEN_RE) ?? [];
	let i = 0;
	const num = (): number => Number.parseFloat(tokens[i++] ?? "0");
	while (i < tokens.length) {
		switch (tokens[i++]) {
			case "M":
				segments.push({ op: "M", x: num(), y: num() });
				break;
			case "L":
				segments.push({ op: "L", x: num(), y: num() });
				break;
			case "A": {
				const rx = num();
				num(); // ry — circular hulls keep rx == ry
				num(); // x-axis rotation — unused on circular arcs
				const largeArc = num() !== 0;
				const sweep = num() !== 0;
				segments.push({
					op: "A",
					r: rx,
					x: num(),
					y: num(),
					largeArc,
					sweep,
				});
				break;
			}
			case "Z":
				segments.push({ op: "Z" });
				break;
			default:
				// The token regex yields only commands and numbers; a number
				// outside a command is malformed authored data — skip it.
				break;
		}
	}
	return segments;
}

/** The enclosing-circle radius of an authored hitbox path: the farthest
 *  M/L/A endpoint from the path origin (the mirror of world.rs
 *  ::hitbox_radius; an A command's rx ry rot laf sf skip before its
 *  endpoint). */
export function hitboxRadius(path: string): number {
	let max = 0;
	let coords: number[] = [];
	let skip = 0; // an A command's rx ry rot laf sf before its endpoint
	for (const token of path.match(TOKEN_RE) ?? []) {
		if (token.length === 1 && /[MLAZ]/i.test(token)) {
			skip = token.toUpperCase() === "A" ? 5 : 0;
			continue;
		}
		if (skip > 0) {
			skip -= 1;
			continue;
		}
		coords.push(Number.parseFloat(token));
		if (coords.length === 2) {
			max = Math.max(max, Math.hypot(coords[0] ?? 0, coords[1] ?? 0));
			coords = [];
		}
	}
	return max;
}

export interface TraceOptions {
	/** Screen-space centre. */
	sx: number;
	sy: number;
	/** World units the path's enclosing circle spans — the row's `r` (or
	 *  the padded outline radius); the path scales to it. */
	radius: number;
	/** Screen-space rotation (radians): the silhouette's forward (the
	 *  authored −y) turns here. */
	angle: number;
}

/** SVG endpoint→center conversion for a circular arc (the standard
 *  algorithm, the W3C implementation note): the centre on the chord's
 *  perpendicular bisector, the side chosen by the flags, plus the two
 *  bounding angles. A chord longer than the diameter clamps to a
 *  half-circle (authored hulls never exceed it). */
function arcCenter(
	x1: number,
	y1: number,
	r: number,
	x2: number,
	y2: number,
	largeArc: boolean,
	sweep: boolean,
): { cx: number; cy: number; a0: number; a1: number } {
	const x1p = (x1 - x2) / 2;
	const y1p = (y1 - y2) / 2;
	const d2 = x1p * x1p + y1p * y1p;
	const factor = Math.max(1, (r * r) / d2);
	const co = Math.sqrt(factor - 1);
	const sign = largeArc !== sweep ? 1 : -1;
	const cxp = sign * co * y1p;
	const cyp = -sign * co * x1p;
	const cx = cxp + (x1 + x2) / 2;
	const cy = cyp + (y1 + y2) / 2;
	return {
		cx,
		cy,
		a0: Math.atan2(y1 - cy, x1 - cx),
		a1: Math.atan2(y2 - cy, x2 - cx),
	};
}

/** Trace the authored hull onto the context: M/L as line work, A as a
 *  canvas arc (sweep 1 draws clockwise in the path's y-down frame —
 *  canvas's increasing-angle direction), Z closed. Every call is plain
 *  ctx.moveTo/lineTo/arc in SCREEN coordinates — the stubbed tests and a
 *  real canvas read them identically. */
export function traceHitbox(
	ctx: CanvasRenderingContext2D,
	path: string,
	options: TraceOptions,
): void {
	const authored = hitboxRadius(path);
	const scale = authored > 0 ? options.radius / authored : 1;
	const cos = Math.cos(options.angle);
	const sin = Math.sin(options.angle);
	/** The authored local point → screen. */
	const toScreen = (x: number, y: number): { x: number; y: number } => ({
		x: options.sx + (x * cos - y * sin) * scale,
		y: options.sy + (x * sin + y * cos) * scale,
	});
	// Uniform scale + rotation preserve an arc's radius ratio, orientation
	// and bounding angles — only the centre moves. So the centre solves in
	// the authored frame and transforms like any point.
	let pen = { x: 0, y: 0 };
	ctx.beginPath();
	for (const segment of parseHitbox(path)) {
		switch (segment.op) {
			case "M": {
				pen = { x: segment.x, y: segment.y };
				const at = toScreen(pen.x, pen.y);
				ctx.moveTo(at.x, at.y);
				break;
			}
			case "L": {
				pen = { x: segment.x, y: segment.y };
				const at = toScreen(pen.x, pen.y);
				ctx.lineTo(at.x, at.y);
				break;
			}
			case "A": {
				const { cx, cy, a0, a1 } = arcCenter(
					pen.x,
					pen.y,
					segment.r,
					segment.x,
					segment.y,
					segment.largeArc,
					segment.sweep,
				);
				const centre = toScreen(cx, cy);
				ctx.arc(centre.x, centre.y, segment.r * scale, a0, a1, !segment.sweep);
				pen = { x: segment.x, y: segment.y };
				break;
			}
			case "Z":
				ctx.closePath();
				break;
		}
	}
}
