// The canvas lib's read-only renderer (019 P8.2): the editor core's graph
// grammar rendered with no draft ownership, no write path, no library —
// the product inspector's read and the canvas showcase's gallery mount
// the same surface. The program is data: nodes, pins, literal values and
// wires draw exactly as the editor draws them (one geometry, one CSS
// vocabulary), every control in the editor's honest disabled state, and
// every listener left off — save the Modules view's own drag-pan, which
// moves the read, never the program.

import { costBadge, DYNAMIC_COST_TITLE } from "../editor/cost";
import {
	isDecide,
	literalDefault,
	nodeType,
	pinsFor,
} from "../editor/registry";
import {
	type NodeType,
	type PinDef,
	PROGRAM_VERSION,
	type ProgramJson,
} from "../editor/types";
import nodesJson from "../../../data/game/nodes.json";
import { contentExtents, pinPoint, wirePath } from "./geometry";

/** The authored energy cost per node key — the sim's load pricing, read
 *  from the same data home. The editor grammar carries ticks, not energy. */
const NODE_ENERGY: ReadonlyMap<string, number> = new Map(
	(nodesJson as ReadonlyArray<{ key: string; energy: number }>).map((n) => [
		n.key,
		n.energy,
	]),
);

/** One placed node the renderer tracks while it draws: the definition,
 *  the program row, and the element it built. */
interface Placed {
	readonly json: ProgramJson["nodes"][number];
	readonly def: ReturnType<typeof nodeType>;
	readonly pins: ReadonlyArray<PinDef>;
	readonly el: HTMLElement;
}

/** A static, disabled control — the editor's field material in its
 *  honest disabled state, never an editable input. */
const staticField = (value: string): HTMLElement => {
	const span = document.createElement("span");
	span.className = "field-input field-disabled";
	span.textContent = value;
	return span;
};

const staticValue = (
	value: string | number | boolean | ReadonlyArray<string>,
): string => {
	if (Array.isArray(value))
		return value.filter((o) => typeof o === "string").join(", ");
	if (typeof value === "boolean") return value ? "true" : "false";
	return String(value);
};

/** How the read-only canvas frames its program: `whole` fits the graph
 *  into the box on both axes (a preview — the right panel, a gallery
 *  crop); `actual` draws at 100% and pans by drag (the Modules reading
 *  area — agent programs are wide, and text must stay readable). Neither
 *  mode scrolls or zooms: the host clips, the graph transforms. */
export type CanvasFit = "actual" | "whole";

interface PanState {
	tx: number;
	ty: number;
}

/** The pan offsets live per host, so a re-render keeps the reader's
 *  place; a new program is a new subject and resets it. */
const pans = new WeakMap<Element, PanState>();
const panAborts = new WeakMap<Element, AbortController>();

const place = (
	host: Element,
	graph: HTMLElement,
	extents: { x: number; y: number },
	fit: CanvasFit,
): void => {
	const width = host.clientWidth || 1;
	const height = host.clientHeight || 1;
	const scale =
		fit === "whole"
			? Math.max(
					0.05,
					Math.min(
						1,
						width / Math.max(1, extents.x),
						height / Math.max(1, extents.y),
					),
				)
			: 1;
	const contentWidth = extents.x * scale;
	const contentHeight = extents.y * scale;
	const state = pans.get(host) ?? { tx: 0, ty: 0 };
	if (fit === "whole") {
		state.tx = (width - contentWidth) / 2;
		state.ty = (height - contentHeight) / 2;
	} else {
		// A program narrower than the box centres; a wider one clamps so
		// the graph can never be dragged out of reach.
		state.tx =
			contentWidth <= width
				? (width - contentWidth) / 2
				: Math.min(0, Math.max(width - contentWidth, state.tx));
		state.ty =
			contentHeight <= height
				? (height - contentHeight) / 2
				: Math.min(0, Math.max(height - contentHeight, state.ty));
	}
	pans.set(host, state);
	graph.style.width = `${extents.x}px`;
	graph.style.height = `${extents.y}px`;
	graph.style.transform = `translate(${state.tx}px, ${state.ty}px) scale(${scale})`;
};

const wirePan = (
	host: HTMLElement,
	graph: HTMLElement,
	extents: { x: number; y: number },
): void => {
	panAborts.get(host)?.abort();
	const abort = new AbortController();
	panAborts.set(host, abort);
	const state = pans.get(host) ?? { tx: 0, ty: 0 };
	let drag: { x: number; y: number } | null = null;
	host.addEventListener(
		"pointerdown",
		(event: PointerEvent) => {
			drag = { x: event.clientX, y: event.clientY };
			host.classList.add("canvas-panning");
			host.setPointerCapture(event.pointerId);
			event.preventDefault();
		},
		{ signal: abort.signal },
	);
	host.addEventListener(
		"pointermove",
		(event: PointerEvent) => {
			if (drag === null) return;
			state.tx += event.clientX - drag.x;
			state.ty += event.clientY - drag.y;
			drag = { x: event.clientX, y: event.clientY };
			place(host, graph, extents, "actual");
		},
		{ signal: abort.signal },
	);
	const end = (): void => {
		drag = null;
		host.classList.remove("canvas-panning");
	};
	host.addEventListener("pointerup", end, { signal: abort.signal });
	host.addEventListener("pointercancel", end, { signal: abort.signal });
};

/** Re-mark the executing node without rebuilding the graph: the live
 *  highlight changes every tick, and a rebuild would undo a pan. */
export const setExecutingNode = (
	host: Element,
	highlight: string | null,
): void => {
	for (const node of host.querySelectorAll<HTMLElement>(".node")) {
		node.classList.toggle(
			"node-executing",
			highlight !== null && node.dataset.id === highlight,
		);
	}
};

/** Render `program` into `host` read-only. The host keeps its own box;
 *  the canvas fills it and frames the graph per `fit`. Unknown node types
 *  drop (the editor's load rule); a shape-mismatched program renders the
 *  empty state with the caller's note. */
export const renderCanvas = (
	host: Element,
	program: ProgramJson,
	note = "read-only",
	highlight: string | null = null,
	fit: CanvasFit = "whole",
): void => {
	host.textContent = "";
	// A new program is a new subject: the old pan is not the reader's place.
	pans.delete(host);
	pans.set(host, { tx: 0, ty: 0 });
	panAborts.get(host)?.abort();
	const root = document.createElement("div");
	root.className = "editor-area";
	root.setAttribute("aria-label", `program canvas (${note})`);
	const graph = document.createElement("div");
	graph.className = "graph";
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("class", "wires");
	const layer = document.createElement("div");
	layer.className = "layer";
	graph.append(svg, layer);
	root.append(graph);
	host.append(root);

	const valid =
		program &&
		program.version === PROGRAM_VERSION &&
		Array.isArray(program.nodes) &&
		Array.isArray(program.edges);
	if (!valid) {
		const status = document.createElement("div");
		status.className = "editor-status";
		const span = document.createElement("span");
		span.className = "status-idle";
		span.textContent = note;
		status.append(span);
		root.append(status);
		return;
	}

	// ---- nodes ----
	const placed: Placed[] = [];
	for (const json of program.nodes) {
		let def: NodeType;
		try {
			def = nodeType(json.type);
		} catch {
			continue; // unknown types drop, as the editor's load drops them
		}
		const pins = pinsFor(def, json.fields);
		const el = document.createElement("div");
		el.className =
			highlight !== null && highlight === json.id
				? "node node-executing"
				: "node";
		el.dataset.id = json.id;
		el.style.left = `${json.x}px`;
		el.style.top = `${json.y}px`;

		// The hover read: what the node is, what it costs, what it holds.
		// A tooltip, not an editor: the read-only surface never mutates.
		const tipLines = [
			def.label,
			def.key,
			`energy ${NODE_ENERGY.get(def.key) ?? 0}`,
			`ticks ${def.ticks ?? "dynamic"}`,
		];
		const fieldEntries = Object.entries(json.fields ?? {});
		if (fieldEntries.length > 0) {
			tipLines.push(
				fieldEntries
					.map(([key, value]) => `${key}: ${staticValue(value)}`)
					.join(" · "),
			);
		}
		el.addEventListener("pointerenter", () => {
			if (el.querySelector(".node-tip") !== null) return;
			const tip = document.createElement("div");
			tip.className = "node-tip";
			tip.textContent = tipLines.join("\n");
			el.append(tip);
		});
		el.addEventListener("pointerleave", () => {
			el.querySelector(".node-tip")?.remove();
		});

		const header = document.createElement("div");
		header.className = `node-header node-header-${def.group}`;
		header.textContent = def.label;
		const wired = (pin: string): boolean =>
			program.edges.some((q) => q.to.node === json.id && q.to.pin === pin);
		const badge = costBadge(def, json.fields, wired);
		const cost = document.createElement("span");
		cost.className = "cost";
		cost.textContent = badge.text;
		if (badge.dynamic) {
			cost.title = DYNAMIC_COST_TITLE;
			cost.setAttribute("aria-label", DYNAMIC_COST_TITLE);
		}
		header.append(cost);
		// The decide family's oracle marker reads the same as the editor's.
		if (isDecide(def.key)) {
			const consult = document.createElement("span");
			consult.className = "cost consult";
			consult.dataset.consult = "";
			consult.textContent = "oracle";
			header.append(consult);
		}
		el.append(header);

		for (const p of pins) {
			const row = document.createElement("div");
			row.className = p.dir === "out" ? "row out-row" : "row";
			const dot = document.createElement("span");
			dot.className = `pin pin-${p.dir} pin-${p.kind}`;
			dot.dataset.node = json.id;
			dot.dataset.pin = p.name;
			dot.dataset.dir = p.dir;
			dot.dataset.kind = p.kind;
			row.append(dot);
			if (p.label || p.dir === "in") {
				const label = document.createElement("span");
				label.className = "row-label";
				label.textContent = p.label || p.name;
				row.append(label);
			}
			if (p.dir === "in" && p.literal) {
				const value =
					json.fields?.[p.name] ?? literalDefault(json.type, p.name);
				row.append(staticField(staticValue(value)));
			}
			el.append(row);
		}

		for (const f of def.fields ?? []) {
			const row = document.createElement("div");
			row.className = "row";
			const label = document.createElement("span");
			label.className = "row-label";
			label.textContent = f.label;
			const value = json.fields?.[f.key] ?? f.default;
			row.append(label, staticField(staticValue(value)));
			el.append(row);
		}

		layer.append(el);
		placed.push({ json, def, pins, el });
	}

	// ---- wires (the from-pin's kind names the class, as the editor's) ----
	const byId = new Map(placed.map((p) => [p.json.id, p]));
	const pinIndex = (p: Placed, name: string): PinDef | null =>
		p.pins.find((q) => q.name === name) ?? null;
	for (const edge of program.edges) {
		const from = byId.get(edge.from.node);
		const to = byId.get(edge.to.node);
		if (!from || !to) continue;
		const fp = pinIndex(from, edge.from.pin);
		const tp = pinIndex(to, edge.to.pin);
		if (!fp || !tp) continue;
		const a = pinPoint(from.json, from.pins.indexOf(fp), fp.dir);
		const b = pinPoint(to.json, to.pins.indexOf(tp), tp.dir);
		const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
		path.setAttribute("d", wirePath(a, b));
		path.setAttribute("class", `wire wire-${fp.kind}`);
		svg.append(path);
	}

	// ---- the framing: fit-whole, or 100% with drag-pan; never a scroll ----
	const extents = contentExtents(
		placed.map((p) => ({
			x: p.json.x,
			y: p.json.y,
			rows: p.pins.length + (p.def.fields?.length ?? 0),
		})),
	);
	graph.style.transformOrigin = "0 0";
	place(host, graph, extents, fit);
	if (fit === "actual") wirePan(host as HTMLElement, graph, extents);
};
