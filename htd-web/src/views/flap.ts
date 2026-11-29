// The split-flap cell (008 P7.3): one `<htd-flap>` custom element per cell.
// foldkit's custom-element seam is the framework's answer to a stateful DOM
// widget inside a pure view — the views read the model and emit a value, the
// element owns the fold choreography (the leaf carries the old glyph down
// past the seam; at the midpoint the bottom swaps; the amber under-face
// glints). The cell's previous value never touches the shell's model, whose
// shape is fixed (008 P6). Static top/bottom halves render the glyph through
// clipped text boxes; the visual halves are aria-hidden so the cell has one
// label (`role="img"` + `aria-label`, set by the view). Reduced motion
// renders changes directly — the board tells, it does not flip. The banner
// cascade is the same fold replayed per cell at mount, staggered by CSS off
// the `cascadeIndex` the banner passes; past a plain fold's duration the
// element is a static plate.

import { Schema } from "effect";
import { CustomElement } from "foldkit";
import type { HtmlBuilder } from "foldkit/html";
import { MOTION } from "../tokens";

/** The tag the element registers under. */
export const FLAP_TAG = "htd-flap";

/** The banner cascade's per-cell delay rides this CSS custom property; a
 *  plain fold leaves it unset and lands 0 (the rules fall back to 0). */
const CELL_INDEX_VAR = "--htd-cell-i";

/** One split-flap cell. The view composes the host's classes (material +
 *  size) and the one label; this element builds only the internals. */
class FlapCell extends HTMLElement {
	private current: string | undefined;
	private built = false;
	private pendingCascade: number | undefined;
	private fastFold = false;
	private topGlyph: HTMLSpanElement | undefined;
	private bottomGlyph: HTMLSpanElement | undefined;
	private leaf: HTMLSpanElement | undefined;
	private leafFace: HTMLSpanElement | undefined;
	private under: HTMLSpanElement | undefined;
	private timers: Array<number> = [];

	connectedCallback(): void {
		this.build();
		this.render(this.current ?? "");
		// A cascade cell mounts mid-fold (a plain cell mounts settled).
		if (this.pendingCascade !== undefined) {
			this.applyCascade();
		}
	}

	disconnectedCallback(): void {
		// Nothing outlives its owner: a cell removed mid-fold clears its
		// timers instead of firing against a detached plate.
		this.clearTimers();
	}

	/** The fold target. A first paint renders directly; a change folds. */
	set value(next: string) {
		const old = this.current;
		this.current = next;
		if (!this.built) {
			// Props land before connection; the paint happens in
			// connectedCallback with this value.
			return;
		}
		if (old === undefined || next === old) {
			this.render(next);
			return;
		}
		this.fold(old, next);
	}

	get value(): string {
		return this.current ?? "";
	}

	/** The clock cells' short fold (the one clock): the host scopes the
	 *  fold duration variable to `clockFlipMs`, so the leaf animation and
	 *  the settle timers settle inside the 1 s cadence the seconds digit
	 *  folds on. Set before or after connection. */
	set fast(next: boolean) {
		this.fastFold = next;
		this.classList.toggle("flap-fast", next);
		if (next) {
			this.style.setProperty("--htd-dur-flip", "var(--htd-dur-flip-fast)");
		} else {
			this.style.removeProperty("--htd-dur-flip");
		}
	}

	get fast(): boolean {
		return this.fastFold;
	}

	/** The banner cascade's index: mounts fold in staggered, one
	 *  `flipStaggerMs` per cell. */
	set cascadeIndex(index: number | undefined) {
		this.pendingCascade = index;
		if (index === undefined) {
			this.style.removeProperty(CELL_INDEX_VAR);
			return;
		}
		this.style.setProperty(CELL_INDEX_VAR, String(index));
		// A prop that lands after connection (a patch, not a mount) still
		// cascades — the mount fold runs from here.
		if (this.built && this.pendingCascade !== undefined) {
			this.applyCascade();
		}
	}

	/** The mount fold: the leaf (a blank plate) folds away revealing the
	 *  glyph, staggered by CSS off the cell's index. The hold keeps the
	 *  plate invisible until the cell's own fold fires, so a remounted
	 *  banner never shows an all-blank row (the P10.4 finish review F5).
	 *  Reduced motion skips both — the board tells, it does not flip. */
	private applyCascade(): void {
		if (this.reducedMotion()) return;
		this.classList.add("flap-cascade-hold");
		this.leaf?.classList.add("flap-leaf-fold");
		this.under?.classList.add("flap-under-glint");
		if (this.leafFace) this.leafFace.textContent = "";
	}

	private reducedMotion(): boolean {
		return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	}

	private build(): void {
		if (this.built) return;
		this.built = true;
		// The amber under-face: one material overlap, revealed only while
		// the leaf is mid-fold.
		this.under = document.createElement("span");
		this.under.className = "flap-under-face motion-reduce:motion-still";
		this.under.setAttribute("aria-hidden", "true");
		// The static halves: the glyph renders through a text box twice the
		// cell's height, clipped to the half; the bottom box shifts up one
		// full height to read the glyph's lower half.
		const topHalf = document.createElement("span");
		topHalf.className = "flap-half flap-half-top";
		topHalf.setAttribute("aria-hidden", "true");
		this.topGlyph = document.createElement("span");
		this.topGlyph.className = "flap-glyph";
		topHalf.append(this.topGlyph);
		const bottomHalf = document.createElement("span");
		bottomHalf.className = "flap-half flap-half-bottom";
		bottomHalf.setAttribute("aria-hidden", "true");
		this.bottomGlyph = document.createElement("span");
		this.bottomGlyph.className = "flap-glyph flap-glyph-bottom";
		bottomHalf.append(this.bottomGlyph);
		// The seam: one dark hairline across the fold line.
		const seam = document.createElement("span");
		seam.className = "flap-seam";
		seam.setAttribute("aria-hidden", "true");
		// The folding leaf, over everything while a fold runs.
		this.leaf = document.createElement("span");
		this.leaf.className = "flap-leaf";
		this.leaf.setAttribute("aria-hidden", "true");
		this.leafFace = document.createElement("span");
		this.leafFace.className = "flap-leaf-face";
		this.leaf.append(this.leafFace);
		this.append(this.under, topHalf, bottomHalf, seam, this.leaf);
	}

	/** Fold to `next`. The leaf carries the old glyph down past the seam;
	 *  at the midpoint the bottom swaps to the new glyph; at the end the
	 *  cell renders settled. Reduced motion renders directly. */
	private fold(old: string, next: string): void {
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			this.render(next);
			return;
		}
		this.clearTimers();
		// Restart the fold when flips land back-to-back.
		this.leaf?.classList.remove("flap-leaf-fold");
		this.under?.classList.remove("flap-under-glint");
		void this.offsetWidth;
		if (this.topGlyph) this.topGlyph.textContent = next;
		if (this.bottomGlyph) this.bottomGlyph.textContent = old;
		if (this.leafFace) this.leafFace.textContent = old;
		this.leaf?.classList.add("flap-leaf-fold");
		this.under?.classList.add("flap-under-glint");
		const ms = this.fastFold ? MOTION.clockFlipMs : MOTION.flipMs;
		const half = Math.round(ms / 2);
		this.timers.push(
			window.setTimeout(() => {
				if (this.bottomGlyph) this.bottomGlyph.textContent = next;
			}, half),
		);
		this.timers.push(
			window.setTimeout(() => {
				this.render(next);
			}, ms),
		);
	}

	/** Settled paint: every face reads the same glyph, no fold runs. */
	private render(text: string): void {
		this.clearTimers();
		if (!this.built) return;
		if (this.topGlyph) this.topGlyph.textContent = text;
		if (this.bottomGlyph) this.bottomGlyph.textContent = text;
		if (this.leafFace) this.leafFace.textContent = text;
		this.leaf?.classList.remove("flap-leaf-fold");
		this.under?.classList.remove("flap-under-glint");
	}

	private clearTimers(): void {
		for (const id of this.timers) window.clearTimeout(id);
		this.timers = [];
	}
}

if (typeof customElements !== "undefined" && !customElements.get(FLAP_TAG)) {
	customElements.define(FLAP_TAG, FlapCell);
}

/** The typed binding foldkit's views build the cell with: `Flap.Value(text)`
 *  feeds the fold, `Flap.CascadeIndex(i)` staggers a banner cascade. */
export const Flap = CustomElement.define({
	tag: FLAP_TAG,
	properties: {
		value: Schema.String,
		cascadeIndex: Schema.optional(Schema.Number),
		fast: Schema.optional(Schema.Boolean),
	},
	events: {},
});

/** The cell sizes the Board composes (DESIGN.md Components). The banner
 *  sizes ride beside the board's: the cascade letters and their compact
 *  step past fourteen characters. */
export type FlapSize =
	| "xl"
	| "md"
	| "sm"
	| "clock"
	| "xs"
	| "banner"
	| "banner-compact";

/** The steps the four flap sizes take under the 900px breakpoint; the sm
 *  and xs sizes keep their heights. */
const NARROW: Partial<Record<FlapSize, string>> = {
	xl: "board-down:flap-xl-narrow",
	md: "board-down:flap-md-narrow",
	banner: "board-down:flap-banner-narrow",
};

export interface FlapCellOptions {
	/** The glyph the cell announces; the fold target. */
	readonly value: string;
	readonly size: FlapSize;
	/** The one label. Defaults to the value; the wave row labels "wave N",
	 *  the roll cell labels the roll's line. */
	readonly label?: string | undefined;
	/** Set on banner cascade cells: the fold mounts staggered. */
	readonly cascadeIndex?: number | undefined;
	/** The clock cells' short fold (the one clock — see MOTION.clockFlipMs). */
	readonly fast?: boolean | undefined;
	/** Extra host classes (a roster state, the roll's hot state). */
	readonly class?: string | undefined;
}

/** One flap cell in a view: the host carries the material + size classes and
 *  the single `role="img"` label; the element carries the fold. */
export const flapCell = <M>(
	h: HtmlBuilder<M>,
	{ value, size, label, cascadeIndex, fast, class: extra }: FlapCellOptions,
) => {
	const cell = Flap.withMessage(h);
	return cell(
		[
			cell.Value(value),
			...(cascadeIndex !== undefined ? [cell.CascadeIndex(cascadeIndex)] : []),
			...(fast !== undefined ? [cell.Fast(fast)] : []),
			h.Role("img"),
			h.Attribute("aria-label", label ?? value),
			h.Class(
				["flap-cell", `flap-${size}`, NARROW[size], extra]
					.filter((part) => part !== undefined && part.length > 0)
					.join(" "),
			),
		],
		[],
	);
};
