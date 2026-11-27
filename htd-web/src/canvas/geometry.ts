// The canvas lib's geometry (018 P8.2): the program graph's layout
// constants and pure coordinate math, extracted from the editor core so
// the read-only renderer and the editor draw ONE graph grammar. No DOM
// decisions here — coordinates, distances, and the fit scale only; the
// callers own the elements.

import type { PinDef } from "../editor/types";

/** The node card's layout (the editor's ruled grid): width, the header
 *  band, the per-row height, and the pin center's inset from the node
 *  edge. */
export const NODE_W = 170;
export const HEADER_H = 26;
export const ROW_H = 22;
export const EDGE_R = 7; // pin center inset from the node edge

/** W17: scale-to-fit floor — below this the graph pans instead of
 *  shrinking (the editor); a read-only canvas keeps the same floor so a
 *  crop never renders a different grammar. */
export const FIT_MIN_SCALE = 0.45;

/** The extent floor every fit measures against — the empty graph's
 *  breathing room (two node widths, four node heights). */
export const MIN_EXTENTS = { x: 2 * NODE_W, y: 4 * 150 };

/** A node's on-graph position (program coordinates, px). */
export interface GraphPosition {
	x: number;
	y: number;
}

/** The pin center for the `index`-th pin row of a node at `node`: out
 *  pins sit at the right edge, in pins at the left. */
export const pinPoint = (
	node: GraphPosition,
	index: number,
	dir: PinDef["dir"],
): GraphPosition => ({
	x: node.x + (dir === "out" ? NODE_W - EDGE_R : EDGE_R),
	y: node.y + HEADER_H + index * ROW_H + ROW_H / 2,
});

/** The one wire curve: a horizontal cubic between two pin centers whose
 *  lead scales with the run but clamps at the ruled band. */
export const wirePath = (a: GraphPosition, b: GraphPosition): string => {
	const dx = Math.min(120, Math.max(30, Math.abs(b.x - a.x) / 2));
	return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
};

/** The rendered content's extents: the right/bottom-most node bounds over
 *  the floor (a node's height is its header plus one row per pin and per
 *  field, plus the tail padding). */
export const contentExtents = (
	nodes: ReadonlyArray<{ x: number; y: number; rows: number }>,
): { x: number; y: number } => {
	let maxX = MIN_EXTENTS.x;
	let maxY = MIN_EXTENTS.y;
	for (const n of nodes) {
		maxX = Math.max(maxX, n.x + NODE_W);
		maxY = Math.max(maxY, n.y + HEADER_H + n.rows * ROW_H + 12);
	}
	return { x: maxX, y: maxY };
};

/** W17's fit: the scale that fits the content width to the panel's,
 *  floored at FIT_MIN_SCALE (the host scrolls past the floor). */
export const fitScale = (clientWidth: number, contentWidth: number): number =>
	Math.max(FIT_MIN_SCALE, Math.min(1, clientWidth / Math.max(1, contentWidth)));
