// The canvas lib's read-only renderer (019 P8.2): the editor core's graph
// grammar rendered with no draft ownership, no write path, no library —
// the product inspector's read and the canvas showcase's gallery mount
// the same surface. The program is data: nodes, pins, literal values and
// wires draw exactly as the editor draws them (one geometry, one CSS
// vocabulary), every control in the editor's honest disabled state, and
// every listener left off.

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
import {
	contentExtents,
	FIT_MIN_SCALE,
	fitScale,
	pinPoint,
	wirePath,
} from "./geometry";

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

/** Render `program` into `host` read-only. The host keeps its own box;
 *  the canvas fills it and scale-to-fits the graph to the host's width
 *  at the editor's fit floor. Unknown node types drop (the editor's
 *  load rule); a shape-mismatched program renders the empty state with
 *  the caller's note. */
export const renderCanvas = (
	host: Element,
	program: ProgramJson,
	note = "read-only",
	highlight: string | null = null,
	fit: "width" | "contain" = "width",
): void => {
	host.textContent = "";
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

	// ---- the fit (W17's scale-to-fit; no pan — a read-only canvas frames
	// the graph from the corner, exactly the editor's fresh load) ----
	const extents = contentExtents(
		placed.map((p) => ({
			x: p.json.x,
			y: p.json.y,
			rows: p.pins.length + (p.def.fields?.length ?? 0),
		})),
	);
	const widthScale = fitScale(host.clientWidth || 1, extents.x);
	const heightScale =
		fit === "contain" ? (host.clientHeight || 1) / extents.y : Infinity;
	const scale = Math.max(Math.min(widthScale, heightScale), FIT_MIN_SCALE);
	graph.style.transformOrigin = "0 0";
	graph.style.height = `${extents.y}px`;
	graph.style.width = `${extents.x}px`;
	graph.style.transform = `scale(${scale})`;
};
