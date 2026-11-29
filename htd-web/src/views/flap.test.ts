// The flap cell's unit contracts (008 P7.3): a fold runs only on a semantic
// change, the fold carries the old glyph down past the seam and swaps the
// bottom at the midpoint, reduced motion renders directly, a cell removed
// mid-fold clears its timers (nothing outlives its owner), and the cascade
// index rides the element's `--htd-cell-i` custom property for the CSS
// stagger. The one-label rule (`role="img"` + `aria-label`) is the view's,
// so it is pinned in the scene suite.

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { MOTION } from "../tokens";
import { FLAP_TAG } from "./flap";

/** The element as its class exposes it: the value prop feeds the fold, the
 *  cascade index staggers a banner mount, `fast` shortens the clock fold. */
type FlapEl = HTMLElement & {
	value: string;
	cascadeIndex: number | undefined;
	fast: boolean;
};

const build = (value = ""): FlapEl => {
	const el = document.createElement(FLAP_TAG) as FlapEl;
	el.value = value;
	document.body.append(el);
	return el;
};

const glyphText = (el: FlapEl, which: "top" | "bottom"): string | null =>
	el.querySelector(
		`.flap-glyph${which === "bottom" ? ".flap-glyph-bottom" : ""}`,
	)?.textContent ?? null;

describe("the flap cell", () => {
	beforeEach(() => {
		document.body.innerHTML = "";
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	test("a first paint renders directly; a change folds the leaf", () => {
		vi.useFakeTimers();
		const el = build("07");
		expect(el.querySelector(".flap-leaf-fold")).toBeNull();
		// A semantic change: the leaf folds with the OLD glyph; the top half
		// already reads the new one.
		el.value = "08";
		expect(el.querySelector(".flap-leaf-fold")).not.toBeNull();
		expect(glyphText(el, "top")).toBe("08");
		expect(glyphText(el, "bottom")).toBe("07");
		expect(el.querySelector(".flap-leaf-face")?.textContent).toBe("07");
		// Midpoint: the bottom swaps to the new glyph.
		vi.advanceTimersByTime(MOTION.flipMs / 2);
		expect(glyphText(el, "bottom")).toBe("08");
		// Settle: the fold classes drop, every face reads the new glyph.
		vi.advanceTimersByTime(MOTION.flipMs / 2);
		expect(el.querySelector(".flap-leaf-fold")).toBeNull();
		expect(el.querySelector(".flap-under-glint")).toBeNull();
		expect(glyphText(el, "top")).toBe("08");
		expect(el.querySelector(".flap-leaf-face")?.textContent).toBe("08");
	});

	test("the same value does not fold", () => {
		vi.useFakeTimers();
		const el = build("07");
		el.value = "07";
		expect(el.querySelector(".flap-leaf-fold")).toBeNull();
	});

	test("the clock cells' fast fold settles inside the 1 s cadence", () => {
		vi.useFakeTimers();
		const el = build("07");
		el.fast = true;
		expect(el.classList.contains("flap-fast")).toBe(true);
		el.value = "08";
		// The midpoint swap and the settle both land inside the short
		// token — the dramatic fold would still be mid-leaf here.
		vi.advanceTimersByTime(MOTION.clockFlipMs / 2);
		expect(glyphText(el, "bottom")).toBe("08");
		vi.advanceTimersByTime(MOTION.clockFlipMs / 2);
		expect(el.querySelector(".flap-leaf-fold")).toBeNull();
		expect(el.querySelector(".flap-under-glint")).toBeNull();
		expect(glyphText(el, "top")).toBe("08");
	});

	test("back-to-back flips restart the fold on the newest value", () => {
		vi.useFakeTimers();
		const el = build("01");
		el.value = "02";
		vi.advanceTimersByTime(MOTION.flipMs / 4);
		el.value = "03";
		// The restarted fold carries 02 as the old glyph and swaps at the
		// full half from the restart, not from the first flip.
		expect(glyphText(el, "top")).toBe("03");
		expect(el.querySelector(".flap-leaf-face")?.textContent).toBe("02");
		vi.advanceTimersByTime(MOTION.flipMs / 2);
		expect(glyphText(el, "bottom")).toBe("03");
		vi.advanceTimersByTime(MOTION.flipMs / 2);
		expect(el.querySelector(".flap-leaf-fold")).toBeNull();
	});

	test("reduced motion renders directly — the board tells, it does not flip", () => {
		vi.useFakeTimers();
		const match = vi
			.spyOn(window, "matchMedia")
			.mockReturnValue({ matches: true } as MediaQueryList);
		const el = build("01");
		el.value = "02";
		expect(el.querySelector(".flap-leaf-fold")).toBeNull();
		expect(glyphText(el, "top")).toBe("02");
		expect(glyphText(el, "bottom")).toBe("02");
		match.mockRestore();
	});

	test("a cell removed mid-fold clears its timers", () => {
		vi.useFakeTimers();
		const el = build("01");
		el.value = "02";
		el.remove();
		// The fold's timers never fire against the detached plate: the
		// bottom keeps the old glyph.
		vi.advanceTimersByTime(MOTION.flipMs * 2);
		expect(glyphText(el, "bottom")).toBe("01");
	});

	test("a cascade cell mounts mid-fold: blank leaf, staggered, settle not forced", () => {
		const plain = build("w");
		expect(plain.querySelector(".flap-leaf-fold")).toBeNull();
		// A plain fold carries no hold: the cell is settled, visible.
		expect(plain.classList.contains("flap-cascade-hold")).toBe(false);
		const cascaded = document.createElement(FLAP_TAG) as FlapEl;
		cascaded.value = "w";
		cascaded.cascadeIndex = 2;
		document.body.append(cascaded);
		expect(cascaded.style.getPropertyValue("--htd-cell-i")).toBe("2");
		// The mount fold: the leaf carries a blank plate away; the glyph
		// shows through both halves from the first frame.
		expect(cascaded.querySelector(".flap-leaf-fold")).not.toBeNull();
		expect(cascaded.querySelector(".flap-leaf-face")?.textContent).toBe("");
		expect(glyphText(cascaded, "top")).toBe("w");
		// The cascade hold arms with the fold (P10.4 finish review F5): the
		// plate stays invisible until the cell's own stagger fires, so a
		// remounted banner never shows an all-blank row. The rule's delay
		// reads the same --htd-cell-i var (uno.config's flap-cascade-hold).
		expect(cascaded.classList.contains("flap-cascade-hold")).toBe(true);
	});

	test("a cascade cell under reduced motion mounts settled", () => {
		const match = vi
			.spyOn(window, "matchMedia")
			.mockReturnValue({ matches: true } as MediaQueryList);
		const el = document.createElement(FLAP_TAG) as FlapEl;
		el.value = "w";
		el.cascadeIndex = 0;
		document.body.append(el);
		expect(el.querySelector(".flap-leaf-fold")).toBeNull();
		// No fold, no hold: the reduced face mounts settled and visible
		// (sequence-reduced's no-blank-beat truth).
		expect(el.classList.contains("flap-cascade-hold")).toBe(false);
		expect(el.querySelector(".flap-leaf-face")?.textContent).toBe("w");
		match.mockRestore();
	});

	test("the visual halves are aria-hidden — one label per cell", () => {
		const el = build("07");
		for (const inner of el.querySelectorAll<HTMLElement>("[aria-hidden]")) {
			expect(inner.getAttribute("aria-hidden")).toBe("true");
		}
		expect(el.getAttribute("role")).toBeNull();
	});
});
