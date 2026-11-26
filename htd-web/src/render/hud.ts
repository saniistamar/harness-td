// The Board: the cabinet that announces the world. Every semantic state
// change arrives as a split-flap fold — wave, clock, the wave's roll, module
// roster states, the banner cascade. 20 Hz row noise (integrity, resource,
// kills) updates as plain tabular text and never flips: the fold carries
// meaning, not motion.
//
// Kept from the incumbent: the ONE warning-threshold system (WARNING drives
// the integrity bands), the rolling 30 s income window (W14), the W10 event
// grammar (wave banner, archetype debut line, loss flash), honest "—" when
// no world row has landed (W7), and the sampled executing-node highlight
// (D7). The refusal toast keeps its alert role on the stage.

import type { Refusal } from "../net/refusals";
import { MOTION, RUST, WARNING } from "../tokens";

/** One split-flap cell: static top/bottom halves plus the folding leaf.
 *  The leaf carries the old glyph down past the seam; at the midpoint the
 *  bottom swaps and the amber under-face glints (the cell's own material
 *  carries the state change). Honors prefers-reduced-motion by rendering
 *  changes directly. */
class FlapCell {
	readonly el: HTMLSpanElement;
	private value: string;
	private top: HTMLSpanElement;
	private bottom: HTMLSpanElement;
	private leafFace: HTMLSpanElement;
	private flipTimer: number | undefined;

	constructor(size: "xl" | "md" | "sm" | "xs", text = "") {
		this.el = document.createElement("span");
		this.el.className = `flap ${size}`;
		this.top = document.createElement("span");
		this.top.className = "flap-top";
		this.bottom = document.createElement("span");
		this.bottom.className = "flap-bottom";
		const leaf = document.createElement("span");
		leaf.className = "flap-leaf";
		this.leafFace = document.createElement("span");
		this.leafFace.className = "flap-leaf-face";
		leaf.append(this.leafFace);
		// One label per cell: the visual halves render through content and
		// would otherwise announce the glyph two to three times.
		this.top.setAttribute("aria-hidden", "true");
		this.bottom.setAttribute("aria-hidden", "true");
		leaf.setAttribute("aria-hidden", "true");
		this.el.setAttribute("role", "img");
		this.el.append(this.top, this.bottom, leaf);
		this.value = text;
		this.render(text);
	}

	/** Fold to `text`. A first paint (empty → value) renders directly; real
	 *  folds run the leaf. `forceFlip` lets the banner cascade fold in from
	 *  an empty cell. */
	set(text: string, forceFlip = false): void {
		if (text === this.value) return;
		const old = this.value;
		this.value = text;
		const reduced = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;
		if (reduced || (!old && !forceFlip)) {
			this.render(text);
			return;
		}
		this.el.classList.remove("flipping");
		// Restart the fold when flips land back-to-back.
		void this.el.offsetWidth;
		this.top.dataset.v = text;
		this.bottom.dataset.v = old;
		this.leafFace.dataset.v = old;
		this.el.classList.add("flipping");
		clearTimeout(this.flipTimer);
		this.flipTimer = window.setTimeout(() => {
			this.bottom.dataset.v = text;
			this.flipTimer = window.setTimeout(() => {
				this.render(text);
			}, MOTION.flipMs / 2);
		}, MOTION.flipMs / 2);
	}

	private render(text: string): void {
		clearTimeout(this.flipTimer);
		this.top.dataset.v = text;
		this.bottom.dataset.v = text;
		this.leafFace.dataset.v = text;
		this.el.setAttribute("aria-label", text);
		this.el.classList.remove("flipping");
	}
}

export type RosterState = "live" | "staged" | "idle";

export interface RosterEntry {
	id: number;
	state: RosterState;
}

const COUNTERS = [
	"integrity",
	"resource",
	"income",
	"kills",
	"highest",
	"restarts",
] as const;
type Counter = (typeof COUNTERS)[number];

const COUNTER_LABEL: Record<Counter, string> = {
	integrity: "integrity",
	resource: "resource",
	income: "income/min",
	kills: "kills",
	highest: "highest",
	restarts: "restarts",
};

/** Rolling income window: resource samples over the last 30 s. */
const INCOME_WINDOW_MS = 30_000;

/** Banner fold-in cell budget: past this the line reads as plain mono text
 *  instead of a cell cascade — the fold stays legible, never a blur. */
const BANNER_CELL_MAX = 24;

export class Board {
	private wave: FlapCell;
	private clock: FlapCell[] = [];
	private ticks: HTMLElement[] = [];
	private roll: FlapCell;
	private rollCell: HTMLSpanElement;
	private rosterEl: HTMLElement;
	private roster = new Map<number, { row: HTMLDivElement; state: FlapCell }>();
	private counters = new Map<Counter, HTMLElement>();
	private statusEl: HTMLElement;
	private toastEl: HTMLElement;
	private bannerEl: HTMLElement;
	private bannerCells: HTMLElement;
	private bannerSubEl: HTMLElement;
	private bannerTimer: number | undefined;
	private flashEl: HTMLElement;
	private flashTimer: number | undefined;
	private toastTimer: number | undefined;
	private lastCounter: Record<Counter, string> = {
		integrity: "",
		resource: "",
		kills: "",
		income: "",
		highest: "",
		restarts: "",
	};
	private lastConn = "";
	private lastModifier: string | null = null;
	/** Resource samples for the rolling income rate (W14): (time, gain). */
	private samples: Array<{ t: number; resource: number; gain: number }> = [];
	private lastSampleAt = 0;

	constructor(
		root: HTMLElement,
		toastRoot: HTMLElement,
		fieldWrap: HTMLElement,
	) {
		const plate = document.createElement("div");
		plate.className = "board-plate";
		plate.textContent = "harness-td";

		// The headline: the wave, on the largest cells the cabinet has.
		const waveRow = document.createElement("div");
		waveRow.className = "board-row wave-row";
		const waveLabel = document.createElement("span");
		waveLabel.className = "board-label";
		waveLabel.textContent = "wave";
		this.wave = new FlapCell("xl", "—");
		waveRow.append(waveLabel, this.wave.el);

		// The clock: mm:ss on four cells over the shared tick graticule.
		const clockRow = document.createElement("div");
		clockRow.className = "board-row";
		const clockLabel = document.createElement("span");
		clockLabel.className = "board-label";
		clockLabel.textContent = "next wave";
		const clockStack = document.createElement("div");
		clockStack.className = "clock-stack";
		const clockCells = document.createElement("div");
		clockCells.className = "clock-cells";
		for (let i = 0; i < 4; i++) {
			const cell = new FlapCell("md", "—");
			this.clock.push(cell);
			clockCells.append(cell.el);
		}
		const tickScale = document.createElement("div");
		tickScale.className = "tick-scale";
		for (let i = 0; i < 12; i++) {
			const tick = document.createElement("i");
			this.ticks.push(tick);
			tickScale.append(tick);
		}
		clockStack.append(clockCells, tickScale);
		clockRow.append(clockLabel, clockStack);

		// The roll: the wave's boundary announcement (Surge/Armored/Swarm).
		const rollRow = document.createElement("div");
		rollRow.className = "board-row";
		const rollLabel = document.createElement("span");
		rollLabel.className = "board-label";
		rollLabel.textContent = "roll";
		this.roll = new FlapCell("sm", "—");
		this.rollCell = this.roll.el;
		rollRow.append(rollLabel, this.rollCell);

		this.rosterEl = document.createElement("div");
		this.rosterEl.className = "board-roster";

		const counters = document.createElement("div");
		counters.className = "board-counters";
		for (const key of COUNTERS) {
			const counter = document.createElement("div");
			counter.className = "counter";
			const label = document.createElement("b");
			label.textContent = COUNTER_LABEL[key];
			const value = document.createElement("span");
			value.dataset.counter = key;
			counter.append(label, value);
			counters.append(counter);
			this.counters.set(key, value);
		}

		this.statusEl = document.createElement("div");
		this.statusEl.className = "board-status";

		root.append(
			plate,
			waveRow,
			clockRow,
			rollRow,
			this.rosterEl,
			counters,
			this.statusEl,
		);

		// W10 event grammar: the banner (wave N / archetype debut) and the
		// loss flash overlay live over the field.
		this.bannerEl = document.createElement("div");
		this.bannerEl.className = "wave-banner";
		this.bannerCells = document.createElement("div");
		this.bannerCells.className = "banner-cells";
		this.bannerSubEl = document.createElement("span");
		this.bannerSubEl.className = "banner-sub";
		this.bannerEl.append(this.bannerCells, this.bannerSubEl);
		this.flashEl = document.createElement("div");
		this.flashEl.className = "loss-flash";
		fieldWrap.append(this.bannerEl, this.flashEl);

		const toastEl = document.createElement("div");
		toastEl.className = "refusal-surface";
		toastEl.setAttribute("role", "alert");
		toastRoot.append(toastEl);
		this.toastEl = toastEl;
	}

	/** W7: no world row (or a not-yet-applied subscription) renders "—" —
	 * the board never invents defaults. */
	update(
		w: {
			wave: number;
			integrity: number;
			resource: number;
			highestWave: number;
			/** u64 on the row — bigint. */
			kills: number | bigint;
			/** u64 on the row — bigint. */
			restarts: number | bigint;
			waveTicksLeft: number;
		} | null,
		now: number,
	): void {
		if (!w) {
			this.wave.set("—");
			for (const cell of this.clock) cell.set("—");
			for (const tick of this.ticks) tick.className = "";
			for (const key of COUNTERS) this.setCounter(key, "—");
			this.lastSampleAt = 0;
			return;
		}
		this.wave.set(String(w.wave).padStart(2, "0"));
		this.setClock(w.waveTicksLeft);
		this.setCounter("integrity", `${Math.round(w.integrity)}`);
		this.setCounter("resource", `${Math.floor(w.resource)}`);
		this.setCounter("kills", String(w.kills));
		this.setCounter("highest", String(w.highestWave));
		this.setCounter("restarts", String(w.restarts));
		this.setCounter("income", this.incomePerMin(w.resource, now));
		// W1: the ONE threshold system drives the integrity bands.
		const pct = (w.integrity / RUST.integrityMax) * 100;
		const value = this.counters.get("integrity")!;
		value.classList.toggle("warn", pct <= WARNING.warn && pct > WARNING.danger);
		value.classList.toggle("danger", pct <= WARNING.danger);
	}

	/** The wave's boundary roll, announced when it changes. `tag` is the
	 *  WaveEvent binding's tag ("None" | "Surge" | "Armored" | "Swarm"). */
	setModifier(tag: string | null): void {
		if (tag === this.lastModifier) return;
		this.lastModifier = tag;
		const announced = tag && tag !== "None" ? tag : null;
		this.roll.set(announced ? announced.toUpperCase() : "—");
		this.rollCell.classList.toggle("roll-hot", announced !== null);
	}

	/** The module roster: one row per defense module, its program state on a
	 *  cell that folds when the state changes. Rows keep module order. */
	setRoster(entries: RosterEntry[]): void {
		const seen = new Set<number>();
		for (const entry of entries) {
			seen.add(entry.id);
			let row = this.roster.get(entry.id);
			if (!row) {
				const el = document.createElement("div");
				el.className = "roster-row";
				const id = document.createElement("span");
				id.className = "roster-id";
				id.textContent = `module ${entry.id}`;
				const state = new FlapCell("xs", "·");
				el.append(id, state.el);
				row = { row: el, state };
				this.roster.set(entry.id, row);
			}
			row.state.el.className = `flap xs roster-state ${entry.state}`;
			row.state.set(
				entry.state === "live"
					? "live"
					: entry.state === "staged"
						? "staged"
						: "idle",
			);
		}
		for (const [id, row] of this.roster) {
			if (!seen.has(id)) {
				row.row.remove();
				this.roster.delete(id);
			}
		}
		// Append in module order; appendChild reorders existing rows in place.
		for (const entry of entries) {
			const row = this.roster.get(entry.id);
			if (row) this.rosterEl.append(row.row);
		}
	}

	/** W11: the status line only touches the DOM when its text truly changes.
	 *  `ok` styles it calm; anything else runs amber on the cabinet. */
	setConnection(text: string, ok: boolean): void {
		if (this.lastConn === text) return;
		this.lastConn = text;
		this.statusEl.textContent = text;
		this.statusEl.classList.toggle("bad", !ok);
	}

	/** W10/R3: the wave banner — the line folds in letter by letter (the
	 *  signature cascade), holds, then fades. Long lines read as plain mono
	 *  text; the archetype debut rides the sub line. */
	showBanner(main: string, sub?: string): void {
		this.bannerCells.textContent = "";
		const chars = [...main];
		if (chars.length > BANNER_CELL_MAX) {
			const plain = document.createElement("span");
			plain.className = "banner-plain";
			plain.textContent = main;
			this.bannerCells.append(plain);
			this.bannerCells.classList.remove("compact");
		} else {
			this.bannerCells.classList.toggle("compact", chars.length > 14);
			chars.forEach((ch, i) => {
				if (ch === " ") {
					const gap = document.createElement("span");
					gap.className = "gap";
					this.bannerCells.append(gap);
					return;
				}
				const cell = new FlapCell("md", "");
				this.bannerCells.append(cell.el);
				window.setTimeout(() => cell.set(ch, true), i * MOTION.flipStaggerMs);
			});
		}
		this.bannerSubEl.textContent = sub ?? "";
		this.bannerEl.classList.add("show");
		clearTimeout(this.bannerTimer);
		this.bannerTimer = window.setTimeout(() => {
			this.bannerEl.classList.remove("show");
			this.bannerTimer = undefined;
		}, MOTION.bannerFadeMs + MOTION.bannerHoldMs);
	}

	/** W10: the loss flash — a red beat across the field when a wave restarts. */
	flashLoss(): void {
		this.flashEl.classList.add("show");
		clearTimeout(this.flashTimer);
		this.flashTimer = window.setTimeout(() => {
			this.flashEl.classList.remove("show");
			this.flashTimer = undefined;
		}, MOTION.lossFlashMs);
	}

	showRefusals(refusals: Refusal[]): void {
		this.toastEl.textContent = "";
		for (const r of refusals) {
			const line = document.createElement("div");
			line.className = "refusal-line";
			if (r.validation) {
				const badge = document.createElement("span");
				badge.className = "refusal-code";
				badge.textContent = r.code;
				line.append(badge);
			}
			const text = document.createElement("span");
			text.textContent = r.node ? `${r.text} (${r.node})` : r.text;
			line.append(text);
			this.toastEl.append(line);
		}
		this.toastEl.classList.add("show");
		clearTimeout(this.toastTimer);
		this.toastTimer = window.setTimeout(() => {
			this.toastEl.classList.remove("show");
			this.toastTimer = undefined;
		}, MOTION.toastMs);
	}

	private setClock(waveTicksLeft: number): void {
		const secs = Math.max(0, Math.ceil((waveTicksLeft * MOTION.tickMs) / 1000));
		const mm = String(Math.floor(secs / 60)).padStart(2, "0");
		const ss = String(secs % 60).padStart(2, "0");
		const text = mm + ss;
		for (let i = 0; i < 4; i++) this.clock[i]?.set(text[i] ?? "—");
		// The graticule: twelve ticks across the wave's span, the last three
		// running hot amber.
		const duration = Number(RUST.waveDurationTicks) || 1;
		const ratio = Math.max(0, Math.min(1, 1 - waveTicksLeft / duration));
		const on = Math.round(ratio * this.ticks.length);
		this.ticks.forEach((tick, i) => {
			tick.className =
				i < on ? (i >= this.ticks.length - 3 ? "hot" : "on") : "";
		});
	}

	private setCounter(key: Counter, text: string): void {
		if (this.lastCounter[key] === text) return;
		this.lastCounter[key] = text;
		this.counters.get(key)!.textContent = text;
	}

	/** Rolling per-minute resource inflow over the last 30 s (W14). Gains
	 *  only — spending (placements, moves) and resets are not negative
	 *  income; the counter measures what the defense earns. */
	private incomePerMin(resource: number, now: number): string {
		if (this.lastSampleAt === 0 || now - this.lastSampleAt >= 1000) {
			const prev = this.samples[this.samples.length - 1];
			const gain = prev ? Math.max(0, resource - prev.resource) : 0;
			this.samples.push({ t: now, resource, gain });
			this.lastSampleAt = now;
		}
		while (
			this.samples.length > 1 &&
			now - this.samples[0].t > INCOME_WINDOW_MS
		)
			this.samples.shift();
		const first = this.samples[0];
		const last = this.samples[this.samples.length - 1];
		const dtMin = (last.t - first.t) / 60_000;
		if (dtMin <= 0) return "—";
		let gains = 0;
		for (const s of this.samples) gains += s.gain;
		return `+${Math.round(gains / dtMin)}`;
	}
}

/** D7: the executing-node highlight rides the subscription but is SAMPLED —
 * ~5 Hz display refresh, not per-tick flicker. Returns the interval handle. */
export function sampleHighlight(
	read: () => string | null,
	apply: (id: string | null) => void,
	intervalMs = MOTION.highlightMs,
): number {
	let last: string | null = null;
	return window.setInterval(() => {
		const cur = read();
		if (cur !== last) {
			last = cur;
			apply(cur);
		}
	}, intervalMs);
}
