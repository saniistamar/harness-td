// The node editor — ported from prototype/src/editor/editor.ts (D7: port,
// don't reinvent) with the P2 defect fixes and the P5 fix-pass additions:
//   D1 — wire-deletion hit-testing: the interaction layer paints over the
//        wire SVG no more (CSS pointer-events), pinAt drops the SVG toggle.
//   D2/W17 — palette spawns claim free grid slots; the auto-grid wraps into
//        columns; loaded graphs scale to fit the panel width.
//   W4 — honest status states: idle / issues / pending / pushed / danger.
//        A refused push stays "refused" until the next push attempt; nothing
//        flips to a calm valid state against a refused chip.
//   W13 — tick-cost badges on node headers; the move node previews its
//        wave-scaled charge.
//   W18 — "clear" arms a red danger state; the next edit's push commits it.
//        The calm green pushed state never describes a disarmed tower.
//   P9.2 — background pan joins the ONE wrapper transform (translate +
//        scale); toLocal reads the pan; the DEV pan probe instruments the
//        gestures and the fit loads (window.__htdPanProbe).

import { costBadge, DYNAMIC_COST_TITLE } from "./cost";
import { cellKey, freeSlot, xyToCell } from "./grid";
import { clearProgram } from "./programs";
import { isDecide, literalDefault, nodeType, pinsFor } from "./registry";
import type {
	EdgeJson,
	FieldValue,
	Issue,
	NodeJson,
	NodeType,
	PinDef,
	PinKind,
	PinRef,
	ProgramJson,
} from "./types";
import { PROGRAM_VERSION } from "./types";

const NODE_W = 170;
const HEADER_H = 26;
const ROW_H = 22;
const EDGE_R = 7; // pin center inset from the node edge
/** W17: scale-to-fit floor — below this the graph pans instead of shrinking. */
const FIT_MIN_SCALE = 0.45;
/** P9.2: the pan probe's ring caps (DEV instrumentation only). */
const PAN_PROBE_CAP = 200;

/** P9.2 pan probe (DEV-only): one entry per pointer event that reaches the
 * editor root; `claimed` names the editor handler that consumed it. */
type PanProbeEvent = {
	at: number;
	type: string;
	target: string;
	claimed: string | null;
};

/** P9.2 pan probe (DEV-only): one entry per program load/clear — the
 * guard-load instrument printing the fit truth at the 0.45 floor. */
type PanProbeFit = {
	nodes: number;
	edges: number;
	scale: number;
	floored: boolean;
	maxX: number;
	maxY: number;
};

type PanProbe = {
	events: PanProbeEvent[];
	fits: PanProbeFit[];
	report: () => string;
};

declare global {
	interface Window {
		__htdPanProbe?: PanProbe;
	}
}

export type StatusKind = "idle" | "issues" | "pending" | "pushed" | "danger";

type Entry = {
	id: string;
	json: NodeJson;
	def: NodeType;
	el: HTMLElement;
	cell: string;
};

export class Editor {
	onChange: (p: ProgramJson) => void = () => {};

	private root: HTMLElement;
	private graph: HTMLElement;
	private svg: SVGSVGElement;
	private layer: HTMLElement;
	private statusEl: HTMLElement;
	private entries = new Map<string, Entry>();
	private edges: EdgeJson[] = [];
	private nextId = 1;
	private selectedNode: string | null = null;
	private selectedEdge = -1;
	private highlightId: string | null = null;
	private tempPath: SVGPathElement | null = null;
	private status: StatusKind = "idle";
	private issues: Issue[] = [];
	/** W13: the wave-scaled move charge the app mirrors from the world row. */
	private moveCharge = 1;
	/** W17: the scale the loaded graph is drawn at. */
	private scale = 1;
	/** P9.2: the pan offset in screen px — rides the SAME wrapper transform
	 * as the scale (one transform, never a second layer), clamped to the
	 * viewport on every write. */
	private pan = { x: 0, y: 0 };
	/** P9.2: the content extents fitToPanel measured (content px); the pan
	 * clamp reads them against the viewport. */
	private fitMax = { x: 2 * NODE_W, y: 4 * 150 };
	/** P9.2: the editor handler that claimed the live gesture — written on
	 * each pointerdown path, read by the DEV ring, cleared on pointerup. */
	private probeClaim: string | null = null;

	constructor(root: HTMLElement) {
		this.root = root;
		this.root.classList.add("editor-area");
		this.root.tabIndex = 0;
		this.graph = document.createElement("div");
		this.graph.className = "graph";
		this.svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		this.svg.setAttribute("class", "wires");
		this.layer = document.createElement("div");
		this.layer.className = "layer";
		this.statusEl = document.createElement("div");
		this.statusEl.className = "editor-status";
		this.graph.append(this.svg, this.layer);
		this.root.append(this.graph, this.statusEl);
		this.root.addEventListener("keydown", (e) => this.onKey(e));
		// P9.2: the background pans; the probe registers AFTER the pan handler
		// so a claimed gesture is recorded as claimed (same-element listeners
		// fire in registration order).
		this.root.addEventListener("pointerdown", (ev) => this.onPointerDown(ev));
		this.renderStatus();
		this.installPanProbe();
	}

	// ---- program in/out ----

	getProgram(): ProgramJson {
		return {
			version: PROGRAM_VERSION,
			nodes: [...this.entries.values()].map((e) => e.json),
			edges: this.edges.map((e) => ({
				from: { ...e.from },
				to: { ...e.to },
			})),
		};
	}

	/** Load a graph. Explicit loads (examples, library) emit and push;
	 * row-driven loads pass silent — the server already runs that program,
	 * pushing it back is a wasted round-trip that can flash a refusal during
	 * a disconnect. Returns false on a version/shape mismatch — callers
	 * surface it (W3): the graph is cleared, never left stale under a new
	 * module's name. */
	loadProgram(p: ProgramJson, silent = false): boolean {
		if (
			!p ||
			p.version !== PROGRAM_VERSION ||
			!Array.isArray(p.nodes) ||
			!Array.isArray(p.edges)
		) {
			this.clearGraph();
			return false;
		}
		this.entries.clear();
		this.edges = p.edges.map((e) => ({ from: { ...e.from }, to: { ...e.to } }));
		let maxId = 0;
		for (const json of p.nodes) {
			let def: NodeType;
			try {
				def = nodeType(json.type);
			} catch {
				continue; // unknown types are dropped; validation reports them via compile
			}
			const m = /^n(\d+)$/.exec(json.id);
			if (m) maxId = Math.max(maxId, parseInt(m[1]!, 10));
			const cell = xyToCell(json.x, json.y);
			this.entries.set(json.id, {
				id: json.id,
				json,
				def,
				el: document.createElement("div"),
				cell: cellKey(cell.col, cell.row),
			});
		}
		this.nextId = maxId + 1;
		this.selectedNode = null;
		this.selectedEdge = -1;
		this.highlightId = null;
		// P9.2: new content, fresh framing — the fit re-clamps from the corner.
		this.pan.x = 0;
		this.pan.y = 0;
		this.render();
		if (!silent) this.emit();
		this.probeFit();
		return true;
	}

	/** W18: the clear idiom — a start-only canvas in the red armed state. No
	 * emit: nothing pushes until the next edit commits the disarm. */
	loadClear(): void {
		this.loadProgram(clearProgram(), true);
		this.showStatus("danger");
	}

	/** W3: drop whatever graph is on screen and show the idle start-only
	 * state (an unloadable row must never leave the previous graph behind). */
	clearGraph(): void {
		this.entries.clear();
		this.edges = [];
		// The seeded start node is n1; the next palette add must be n2, or it
		// overwrites the start and the draft loses its one required entry.
		this.nextId = 2;
		this.selectedNode = null;
		this.selectedEdge = -1;
		this.highlightId = null;
		const cell = { x: 24, y: 24 };
		const json: NodeJson = {
			id: "n1",
			type: "flow.start",
			x: cell.x,
			y: cell.y,
		};
		const def = nodeType("flow.start");
		this.entries.set("n1", {
			id: "n1",
			json,
			def,
			el: document.createElement("div"),
			cell: cellKey(0, 0),
		});
		// P9.2: fresh framing for the cleared canvas too.
		this.pan.x = 0;
		this.pan.y = 0;
		this.render();
		this.probeFit();
	}

	addNode(typeKey: string): void {
		const def = nodeType(typeKey);
		const id = `n${this.nextId++}`;
		const fields: Record<string, FieldValue> = {};
		for (const f of def.fields ?? []) fields[f.key] = f.default;
		for (const p of def.pins) {
			if (p.dir === "in" && p.literal)
				fields[p.name] = literalDefault(typeKey, p.name);
		}
		// D2/W17: claim a free grid slot — nodes never stack, and the grid
		// wraps into columns instead of one below-fold column.
		const occupied = new Set([...this.entries.values()].map((e) => e.cell));
		const slot = freeSlot(occupied);
		const json: NodeJson = { id, type: typeKey, x: slot.x, y: slot.y, fields };
		this.entries.set(id, {
			id,
			json,
			def,
			el: document.createElement("div"),
			cell: cellKey(slot.col, slot.row),
		});
		this.render();
		this.emit();
	}

	// ---- status (W4/W18) ----

	showStatus(kind: StatusKind, issues: Issue[] = []): void {
		this.status = kind;
		this.issues = issues;
		this.renderStatus();
	}

	/** W13: refresh the move-charge preview from the world row's wave. The
	 *  scope is the whole workspace root (the P9.1 ruling): the palette's
	 *  move badge and the node headers move in one beat. */
	setMoveCharge(charge: number): void {
		if (charge === this.moveCharge) return;
		this.moveCharge = charge;
		const scope = this.root.closest(".workspace") ?? this.root;
		for (const el of scope.querySelectorAll<HTMLElement>(
			"[data-move-charge]",
		)) {
			el.textContent = `charge ${charge}`;
		}
	}

	private renderStatus(): void {
		this.statusEl.textContent = "";
		const invalid = new Set(
			this.issues.map((e) => e.nodeId).filter((v): v is string => !!v),
		);
		for (const [id, e] of this.entries)
			e.el.classList.toggle("node-invalid", invalid.has(id));
		if (this.status === "idle") {
			const span = document.createElement("span");
			span.className = "status-idle";
			span.textContent = "idle — this module runs no program; rewrite it";
			this.statusEl.append(span);
			return;
		}
		if (this.status === "pending") {
			const span = document.createElement("span");
			span.className = "status-pending";
			span.textContent = "pushing…";
			this.statusEl.append(span);
			return;
		}
		if (this.status === "pushed") {
			const span = document.createElement("span");
			span.className = "status-pushed";
			// R15c: "live ✓" — truer after an open and after a real push; in
			// both cases the tower runs what you see.
			span.textContent = "live ✓";
			this.statusEl.append(span);
			return;
		}
		if (this.status === "danger") {
			const span = document.createElement("span");
			span.className = "status-danger";
			span.textContent = "tower disarmed — push to confirm";
			this.statusEl.append(span);
			return;
		}
		for (const e of this.issues) {
			const div = document.createElement("div");
			div.className = "status-err";
			div.textContent = e.nodeId
				? `${e.code}: ${e.message} (${e.nodeId})`
				: `${e.code}: ${e.message}`;
			this.statusEl.append(div);
		}
	}

	setHighlight(id: string | null): void {
		if (id === this.highlightId) return;
		if (this.highlightId)
			this.entries.get(this.highlightId)?.el.classList.remove("node-executing");

		this.highlightId = id;
		if (id) this.entries.get(id)?.el.classList.add("node-executing");
	}

	// ---- internals ----

	private emit(): void {
		// W18: any edit after the red armed state commits the disarm — the push
		// proceeds and the danger state hands over to pending.
		this.showStatus("pending");
		this.onChange(this.getProgram());
	}

	/** W17: scale the loaded graph so it fits the panel width (flooring at
	 * FIT_MIN_SCALE; the host scrolls past the floor). Runs on every render.
	 * P9.2: the pan offset rides the SAME wrapper transform as the scale —
	 * `translate(...) scale(...)`, transformOrigin 0 0, never a second
	 * transform — and re-clamps against the fresh extents (ordinary
	 * re-renders keep the pan; loads reset it before render). */
	private fitToPanel(): void {
		let maxX = 2 * NODE_W;
		let maxY = 4 * 150;
		for (const e of this.entries.values()) {
			const rows =
				pinsFor(e.def, e.json.fields).length + (e.def.fields?.length ?? 0);
			maxX = Math.max(maxX, e.json.x + NODE_W);
			maxY = Math.max(maxY, e.json.y + HEADER_H + rows * ROW_H + 12);
		}
		const w = this.root.clientWidth || 1;
		const scale = Math.max(FIT_MIN_SCALE, Math.min(1, w / maxX));
		this.scale = scale;
		this.fitMax.x = maxX;
		this.fitMax.y = maxY;
		this.graph.style.transformOrigin = "0 0";
		this.graph.style.height = `${maxY}px`;
		this.graph.style.width = `${maxX}px`;
		this.setPan(this.pan.x, this.pan.y);
	}

	/** P9.2: write the pan (screen px) and recompose the single wrapper
	 * transform. The clamp keeps the content inside the viewport edges —
	 * a graph that fits is unpannable (its bound collapses to 0). */
	private setPan(x: number, y: number): void {
		const boundX = Math.min(
			0,
			(this.root.clientWidth || 1) - this.fitMax.x * this.scale,
		);
		const boundY = Math.min(
			0,
			(this.root.clientHeight || 1) - this.fitMax.y * this.scale,
		);
		this.pan.x = Math.min(0, Math.max(boundX, x));
		this.pan.y = Math.min(0, Math.max(boundY, y));
		this.graph.style.transform = `translate(${this.pan.x}px, ${this.pan.y}px) scale(${this.scale})`;
	}

	/** P9.2: a pointerdown on the background (root, graph, svg, layer — not
	 * a node, pin, wire, or control, which claim their own gestures first)
	 * starts a pan: the drag offsets the one wrapper transform. */
	private onPointerDown(ev: PointerEvent): void {
		const t = ev.target;
		if (
			t !== this.root &&
			t !== this.graph &&
			t !== this.svg &&
			t !== this.layer
		)
			return;
		ev.preventDefault();
		this.probeClaim = "pan";
		this.root.setPointerCapture(ev.pointerId);
		const startX = ev.clientX;
		const startY = ev.clientY;
		const origX = this.pan.x;
		const origY = this.pan.y;
		const move = (m: PointerEvent) => {
			// Screen-px deltas; setPan clamps against the viewport edges.
			this.setPan(origX + m.clientX - startX, origY + m.clientY - startY);
		};
		const up = () => {
			this.root.removeEventListener("pointermove", move);
			this.root.removeEventListener("pointerup", up);
		};
		this.root.addEventListener("pointermove", move);
		this.root.addEventListener("pointerup", up);
	}

	/** P9.2 instrument-first: the pan probe. DEV-gated like the arena's
	 * recordProbe — production returns before any listener, ring, or closure
	 * exists. The event ring answers "which targets receive gestures, and
	 * does an editor handler claim them" (pointerdowns that stopPropagation
	 * — pins, controls — die before the root listener; the drag's
	 * retargeted pointermoves still reach it, claimed). The fit ring is the
	 * guard-load instrument: one entry per program load/clear, printing the
	 * fit truth at the 0.45 floor. */
	private installPanProbe(): void {
		if (!import.meta.env.DEV) return;
		if (typeof window === "undefined") return;
		const events: PanProbeEvent[] = [];
		const fits: PanProbeFit[] = [];
		const record = (ev: Event): void => {
			const el = ev.target as Element | null;
			const cls = el?.getAttribute("class");
			events.push({
				at: Date.now(),
				type: ev.type,
				target: el
					? `${el.tagName.toLowerCase()}${cls ? `.${cls.split(" ")[0]}` : ""}`
					: "none",
				claimed: this.probeClaim,
			});
			if (events.length > PAN_PROBE_CAP) events.shift();
			if (ev.type === "pointerup") this.probeClaim = null;
		};
		for (const type of ["pointerdown", "pointermove", "pointerup", "wheel"]) {
			this.root.addEventListener(type, record);
		}
		window.__htdPanProbe = {
			events,
			fits,
			report: () => {
				const byTarget = new Map<string, { total: number; claimed: number }>();
				for (const e of events) {
					const slot = byTarget.get(e.target) ?? { total: 0, claimed: 0 };
					slot.total += 1;
					if (e.claimed) slot.claimed += 1;
					byTarget.set(e.target, slot);
				}
				if (byTarget.size === 0) return "pan probe: no gestures recorded";
				return `pan probe — gestures by target (claimed):\n${[...byTarget]
					.map(([t, s]) => `  ${t}: ${s.total} (${s.claimed} claimed)`)
					.join("\n")}`;
			},
		};
	}

	/** P9.2: drop one fit-ring entry (DEV only — the probe window object is
	 * the gate; production pays one optional-chain read). Called after the
	 * load/clear render, when scale and extents are fresh. */
	private probeFit(): void {
		const fits = window.__htdPanProbe?.fits;
		if (!fits) return;
		fits.push({
			nodes: this.entries.size,
			edges: this.edges.length,
			scale: this.scale,
			floored: this.scale <= FIT_MIN_SCALE,
			maxX: this.fitMax.x,
			maxY: this.fitMax.y,
		});
		if (fits.length > PAN_PROBE_CAP) fits.shift();
	}

	private pinPos(
		nodeId: string,
		pinName: string,
	): { x: number; y: number } | null {
		const e = this.entries.get(nodeId);
		if (!e) return null;
		const pins = pinsFor(e.def, e.json.fields);
		const i = pins.findIndex((p) => p.name === pinName);
		if (i < 0) return null;
		const p = pins[i]!;
		return {
			x: e.json.x + (p.dir === "out" ? NODE_W - EDGE_R : EDGE_R),
			y: e.json.y + HEADER_H + i * ROW_H + ROW_H / 2,
		};
	}

	private render(): void {
		this.layer.textContent = "";
		for (const e of this.entries.values()) this.renderNode(e);
		this.renderWires();
		this.fitToPanel();
	}

	private renderNode(e: Entry): void {
		const el = e.el;
		el.textContent = "";
		el.className = "node";
		el.dataset.id = e.id;
		el.style.left = `${e.json.x}px`;
		el.style.top = `${e.json.y}px`;
		if (this.selectedNode === e.id) el.classList.add("node-selected");
		if (this.highlightId === e.id) el.classList.add("node-executing");

		const header = document.createElement("div");
		header.className = `node-header node-header-${e.def.group}`;
		header.textContent = e.def.label;
		// The ruled `~` grammar (P9.1): a literal wait reads its clamped Nt
		// through the one pure helper (cost.ts); a wired t keeps ~; move
		// keeps ~ — its charge badge carries the number. A dynamic badge
		// names what it is, never a mystery glyph.
		const badge = costBadge(e.def, e.json.fields, (pin) =>
			this.edges.some((q) => q.to.node === e.id && q.to.pin === pin),
		);
		const cost = document.createElement("span");
		cost.className = "cost";
		cost.textContent = badge.text;
		if (badge.dynamic) {
			cost.title = DYNAMIC_COST_TITLE;
			cost.setAttribute("aria-label", DYNAMIC_COST_TITLE);
		}
		header.append(cost);
		// 006: decide nodes consult the oracle queue — the small marker tells
		// the author the node may occupy the frame for the full timeout and
		// can fall back to the hidden stream when the oracle is degraded.
		if (isDecide(e.def.key)) {
			const consult = document.createElement("span");
			consult.className = "cost consult";
			consult.dataset.consult = "";
			consult.textContent = "oracle";
			header.append(consult);
		}
		if (e.def.key === "flow.move") {
			const charge = document.createElement("span");
			charge.className = "cost move-charge";
			charge.dataset.moveCharge = "";
			charge.textContent = `charge ${this.moveCharge}`;
			header.append(charge);
		}
		header.addEventListener("pointerdown", (ev) => this.startNodeDrag(e, ev));
		el.append(header);

		for (const p of pinsFor(e.def, e.json.fields)) {
			const row = document.createElement("div");
			row.className = p.dir === "out" ? "row out-row" : "row";
			const dot = document.createElement("span");
			dot.className = `pin pin-${p.dir} pin-${p.kind}`;
			dot.dataset.node = e.id;
			dot.dataset.pin = p.name;
			dot.dataset.dir = p.dir;
			dot.dataset.kind = p.kind;
			dot.addEventListener("pointerdown", (ev) => this.startWire(e, p, ev));
			row.append(dot);
			if (p.label || p.dir === "in") {
				const label = document.createElement("span");
				label.className = "row-label";
				label.textContent = p.label || p.name;
				row.append(label);
			}
			if (p.dir === "in" && p.literal) {
				const wired = this.edges.some(
					(q) => q.to.node === e.id && q.to.pin === p.name,
				);
				const value =
					e.json.fields?.[p.name] ?? literalDefault(e.json.type, p.name);
				const ctrl = this.makeControl(
					p.kind === "bool" ? "bool" : "number",
					value,
					wired,
					(v) => {
						e.json.fields ??= {};
						e.json.fields[p.name] = v;
						this.emit();
					},
				);
				row.append(ctrl);
			}
			el.append(row);
		}

		for (const f of e.def.fields ?? []) {
			const row = document.createElement("div");
			row.className = "row";
			const label = document.createElement("span");
			label.className = "row-label";
			label.textContent = f.label;
			const value = e.json.fields?.[f.key] ?? f.default;
			const kind =
				f.kind === "enum"
					? "enum"
					: f.kind === "bool"
						? "bool"
						: f.kind === "str"
							? "str"
							: f.kind === "strlist"
								? "strlist"
								: "number";
			const ctrl = this.makeControl(
				kind,
				value,
				false,
				(v) => {
					e.json.fields ??= {};
					e.json.fields[f.key] = v;
					this.emit();
				},
				f.options,
			);
			row.append(label, ctrl);
			el.append(row);
		}

		el.addEventListener("pointerdown", () => this.selectNode(e.id));
		this.layer.append(el);
	}

	private makeControl(
		kind: "number" | "bool" | "enum" | "str" | "strlist",
		value: FieldValue,
		wired: boolean,
		commit: (v: FieldValue) => void,
		options?: string[],
	): HTMLElement {
		let ctrl: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
		// The moved styles (P9.4): one field material, flat tokens — the base
		// material on every control, the width token per kind, and the honest
		// disabled state as a class (a wired literal is dimmed, never hidden).
		const fieldClass = (extra: string): string =>
			["field-input", extra].filter((part) => part.length > 0).join(" ");
		if (kind === "enum") {
			const sel = document.createElement("select");
			sel.className = fieldClass("rail-select");
			for (const o of options ?? []) {
				const opt = document.createElement("option");
				opt.value = o;
				opt.textContent = o;
				sel.append(opt);
			}
			sel.value = String(value);
			sel.addEventListener("change", () => commit(sel.value));
			ctrl = sel;
		} else if (kind === "strlist") {
			// One option per line — options are arbitrary strings, so the
			// editor never invents a separator inside them.
			const area = document.createElement("textarea");
			area.className = fieldClass("field-list");
			area.rows = Math.max(2, Array.isArray(value) ? value.length : 2);
			area.value = Array.isArray(value)
				? value.filter((o) => typeof o === "string").join("\n")
				: "";
			area.addEventListener("change", () => {
				commit(
					area.value
						.split("\n")
						.map((o) => o.trim())
						.filter((o) => o !== ""),
				);
			});
			ctrl = area;
		} else if (kind === "str") {
			const text = document.createElement("input");
			text.type = "text";
			text.className = fieldClass("field-text");
			text.value = typeof value === "string" ? value : "";
			text.addEventListener("change", () => commit(text.value));
			ctrl = text;
		} else if (kind === "bool") {
			const box = document.createElement("input");
			box.type = "checkbox";
			box.checked = value === true;
			box.addEventListener("change", () => commit(box.checked));
			ctrl = box;
		} else {
			const num = document.createElement("input");
			num.type = "number";
			num.className = fieldClass("field-num");
			num.step = "any";
			num.value = String(value);
			num.addEventListener("change", () => {
				const v = parseFloat(num.value);
				commit(Number.isFinite(v) ? v : 0);
			});
			ctrl = num;
		}
		ctrl.disabled = wired;
		if (wired) ctrl.classList.add("field-disabled");
		ctrl.addEventListener("pointerdown", (ev) => {
			this.probeClaim = "control";
			ev.stopPropagation();
		});
		return ctrl;
	}

	private selectNode(id: string): void {
		this.selectedNode = id;
		this.selectedEdge = -1;
		this.applySelection();
	}

	private applySelection(): void {
		for (const [id, e] of this.entries)
			e.el.classList.toggle("node-selected", this.selectedNode === id);
		this.svg.querySelectorAll(".wire").forEach((w) => {
			const i = parseInt((w as SVGPathElement).dataset.edge ?? "-1", 10);
			w.classList.toggle("wire-selected", i === this.selectedEdge);
		});
	}

	private startNodeDrag(e: Entry, ev: PointerEvent): void {
		ev.preventDefault();
		this.probeClaim = "node";
		this.selectNode(e.id);
		const startX = ev.clientX;
		const startY = ev.clientY;
		const origX = e.json.x;
		const origY = e.json.y;
		const target = ev.target as HTMLElement;
		target.setPointerCapture(ev.pointerId);
		const move = (m: PointerEvent) => {
			// W17: pointer deltas are screen-space; the graph is scaled.
			e.json.x = origX + (m.clientX - startX) / this.scale;
			e.json.y = origY + (m.clientY - startY) / this.scale;
			e.el.style.left = `${e.json.x}px`;
			e.el.style.top = `${e.json.y}px`;
			this.renderWires();
		};
		const up = () => {
			target.removeEventListener("pointermove", move);
			target.removeEventListener("pointerup", up);
			// The node moved onto a new grid cell: claim it (releasing the old is
			// implicit — the occupied set is recomputed from cells on each spawn).
			const cell = xyToCell(e.json.x, e.json.y);
			e.cell = cellKey(cell.col, cell.row);
			this.emit();
		};
		target.addEventListener("pointermove", move);
		target.addEventListener("pointerup", up);
	}

	private startWire(e: Entry, p: PinDef, ev: PointerEvent): void {
		ev.preventDefault();
		ev.stopPropagation();
		this.probeClaim = "wire";
		const ref: PinRef = { node: e.id, pin: p.name };
		if (p.dir === "out" && p.kind === "exec") this.dropEdges("from", ref);
		if (p.dir === "in" && p.kind !== "exec") this.dropEdges("to", ref);

		const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
		path.setAttribute("class", "wire wire-temp");
		this.svg.append(path);
		this.tempPath = path;
		const target = ev.target as HTMLElement;
		target.setPointerCapture(ev.pointerId);
		const fixedDir = p.dir;
		const pinKind = p.kind;

		const move = (m: PointerEvent) => {
			const a = this.pinPos(ref.node, ref.pin);
			if (!a) return;
			const b = this.toLocal(m.clientX, m.clientY);
			path.setAttribute(
				"d",
				this.wirePath(fixedDir === "out" ? a : b, fixedDir === "out" ? b : a),
			);
		};
		const up = (u: PointerEvent) => {
			target.removeEventListener("pointermove", move);
			target.removeEventListener("pointerup", up);
			path.remove();
			this.tempPath = null;
			const dropped = this.pinAt(u.clientX, u.clientY);
			if (!dropped) return;
			const targetEntry = this.entries.get(dropped.node);
			if (!targetEntry) return;
			const tp = pinsFor(targetEntry.def, targetEntry.json.fields).find(
				(q) => q.name === dropped.pin,
			);
			if (!tp || tp.dir === fixedDir || tp.kind !== pinKind) return;
			const from =
				fixedDir === "out" ? ref : { node: dropped.node, pin: dropped.pin };
			const to =
				fixedDir === "out" ? { node: dropped.node, pin: dropped.pin } : ref;
			this.edges.push({ from, to });
			this.render();
			this.emit();
		};
		target.addEventListener("pointermove", move);
		target.addEventListener("pointerup", up);
	}

	/** D1: the node layer no longer intercepts pointer events, so the topmost
	 * element at the drop point is whatever the user actually sees — a pin, a
	 * wire hit path, or background. No SVG pointer-events toggling needed. */
	private pinAt(cx: number, cy: number): PinRef | null {
		const el = document
			.elementFromPoint(cx, cy)
			?.closest(".pin") as HTMLElement | null;
		if (!el) return null;
		return { node: el.dataset.node!, pin: el.dataset.pin! };
	}

	private toLocal(cx: number, cy: number): { x: number; y: number } {
		const r = this.root.getBoundingClientRect();
		// P9.2: the pan rides the wrapper transform — subtract it before the
		// scale, or every pointer under pan mis-points.
		return {
			x: (cx - r.left - this.pan.x) / this.scale,
			y: (cy - r.top - this.pan.y) / this.scale,
		};
	}

	private wirePath(
		a: { x: number; y: number },
		b: { x: number; y: number },
	): string {
		const dx = Math.min(120, Math.max(30, Math.abs(b.x - a.x) / 2));
		return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
	}

	private dropEdges(side: "from" | "to", ref: PinRef): void {
		const before = this.edges.length;
		this.edges = this.edges.filter(
			(e) => !(e[side].node === ref.node && e[side].pin === ref.pin),
		);
		if (this.edges.length !== before) {
			this.render();
			this.emit();
		}
	}

	private renderWires(): void {
		for (const child of [...this.svg.children]) {
			if (child !== this.tempPath) child.remove();
		}
		this.edges.forEach((e, i) => {
			const a = this.pinPos(e.from.node, e.from.pin);
			const b = this.pinPos(e.to.node, e.to.pin);
			if (!a || !b) return;
			const kind = this.pinKind(e.from);
			const d = this.wirePath(a, b);
			const path = document.createElementNS(
				"http://www.w3.org/2000/svg",
				"path",
			);
			path.setAttribute("d", d);
			path.setAttribute(
				"class",
				`wire wire-${kind}${i === this.selectedEdge ? " wire-selected" : ""}`,
			);
			path.dataset.edge = String(i);
			const hit = document.createElementNS(
				"http://www.w3.org/2000/svg",
				"path",
			);
			hit.setAttribute("d", d);
			hit.setAttribute("class", "wire-hit");
			hit.dataset.edge = String(i);
			hit.addEventListener("pointerdown", (ev) => {
				ev.stopPropagation();
				this.probeClaim = "wire";
				this.selectedEdge = i;
				this.selectedNode = null;
				this.applySelection();
			});
			this.svg.append(path, hit);
		});
	}

	private pinKind(ref: PinRef): PinKind {
		const e = this.entries.get(ref.node);
		return (
			(e &&
				pinsFor(e.def, e.json.fields).find((p) => p.name === ref.pin)?.kind) ??
			"exec"
		);
	}

	private onKey(ev: KeyboardEvent): void {
		if (ev.key !== "Delete" && ev.key !== "Backspace") return;
		const t = ev.target as HTMLElement;
		if (
			t.tagName === "INPUT" ||
			t.tagName === "SELECT" ||
			t.tagName === "TEXTAREA"
		)
			return;
		if (this.selectedNode) {
			this.entries.delete(this.selectedNode);
			this.edges = this.edges.filter(
				(e) =>
					e.from.node !== this.selectedNode && e.to.node !== this.selectedNode,
			);
			if (this.highlightId === this.selectedNode) this.highlightId = null;
			this.selectedNode = null;
			this.render();
			this.emit();
		} else if (
			this.selectedEdge >= 0 &&
			this.selectedEdge < this.edges.length
		) {
			this.edges.splice(this.selectedEdge, 1);
			this.selectedEdge = -1;
			this.render();
			this.emit();
		}
	}
}
