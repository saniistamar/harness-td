// P9.2: the pan letter — background pan joins the ONE wrapper transform
// (translate + scale, never a second transform), the clamp keeps the
// content inside the viewport (a fitting graph is unpannable), and
// toLocal reads the pan so pointers stay honest under pan. The DEV
// probe's rings (event + fit) are asserted too — the fit ring is the
// guard-load instrument.
//
// happy-dom facts this file leans on (probed against happy-dom 21):
//   - setPointerCapture/hasPointerCapture exist — no polyfill needed here;
//     prod calls them unguarded.
//   - clientWidth/clientHeight are always 0 (no layout), and
//     getBoundingClientRect is all-zero. The editor's `|| 1` fallback
//     would shrink the panel to 1px, so the tests pin the panel size with
//     instance properties and treat the root rect as (0, 0).
import { describe, expect, it } from "vitest";
import { Editor } from "./editor";
import { PROGRAM_VERSION, type ProgramJson } from "./types";

const panel = (width: number, height: number): HTMLElement => {
	const root = document.createElement("div");
	root.style.width = `${width}px`;
	root.style.height = `${height}px`;
	Object.defineProperty(root, "clientWidth", { value: width });
	Object.defineProperty(root, "clientHeight", { value: height });
	document.body.append(root);
	return root;
};

const program = (nodes: Array<{ x: number; y: number }>): ProgramJson => ({
	version: PROGRAM_VERSION,
	nodes: nodes.map((n, i) => ({
		id: `n${i + 1}`,
		type: "flow.start",
		x: n.x,
		y: n.y,
	})),
	edges: [],
});

const pointer = (type: string, x: number, y: number): PointerEvent =>
	new PointerEvent(type, {
		clientX: x,
		clientY: y,
		bubbles: true,
		cancelable: true,
		pointerId: 1,
	});

const load = (width: number, height: number, p: ProgramJson) => {
	const root = panel(width, height);
	const editor = new Editor(root);
	editor.loadProgram(p);
	return { root, editor };
};

// A graph whose content is 2170×1460 in an 800×600 panel: wide enough (and
// tall enough) that the 0.45 fit floor engages and both pan bounds open.
const oversized = () =>
	program([
		{ x: 0, y: 0 },
		{ x: 2000, y: 1400 },
	]);

describe("editor pan (P9.2)", () => {
	it("pans the background under the ONE wrapper transform: translate + scale", () => {
		const { root } = load(800, 600, oversized());
		const g = root.querySelector<HTMLElement>(".graph")!;
		// Even before any drag, the transform composes both parts.
		expect(g.style.transform).toBe("translate(0px, 0px) scale(0.45)");

		const layer = root.querySelector<HTMLElement>(".layer")!;
		layer.dispatchEvent(pointer("pointerdown", 400, 300));
		expect(root.hasPointerCapture(1)).toBe(true);
		root.dispatchEvent(pointer("pointermove", 360, 270));
		expect(g.style.transform).toBe("translate(-40px, -30px) scale(0.45)");

		// pointerup ends the pan; further moves change nothing.
		root.dispatchEvent(pointer("pointerup", 360, 270));
		root.dispatchEvent(pointer("pointermove", 100, 100));
		expect(g.style.transform).toBe("translate(-40px, -30px) scale(0.45)");
	});

	it("clamps pan to the viewport: positive drag never yields positive pan", () => {
		const { root } = load(800, 600, oversized());
		const g = root.querySelector<HTMLElement>(".graph")!;
		const layer = root.querySelector<HTMLElement>(".layer")!;
		layer.dispatchEvent(pointer("pointerdown", 400, 300));
		// Right/down overshoot: both bounds are ≤ 0, so pan pins at the corner.
		root.dispatchEvent(pointer("pointermove", 470, 350));
		expect(g.style.transform).toBe("translate(0px, 0px) scale(0.45)");
		// Left/up overshoot: pan stops at the content edge, never past it
		// (bounds are clientWidth − maxX·scale / clientHeight − maxY·scale).
		root.dispatchEvent(pointer("pointermove", 0, 0));
		expect(g.style.transform).toBe(
			`translate(${800 - 2170 * 0.45}px, ${600 - 1460 * 0.45}px) scale(0.45)`,
		);
		root.dispatchEvent(pointer("pointerup", 0, 0));
	});

	it("a graph that fits its panel yields no pan at all", () => {
		// flow.start at (0,0): content 340×600 in a 340×600 panel — both clamp
		// bounds collapse to 0, so any drag is swallowed.
		const { root } = load(340, 600, program([{ x: 0, y: 0 }]));
		const g = root.querySelector<HTMLElement>(".graph")!;
		const layer = root.querySelector<HTMLElement>(".layer")!;
		expect(g.style.transform).toBe("translate(0px, 0px) scale(1)");
		layer.dispatchEvent(pointer("pointerdown", 100, 100));
		root.dispatchEvent(pointer("pointermove", 60, 140));
		root.dispatchEvent(pointer("pointermove", 200, 200));
		expect(g.style.transform).toBe("translate(0px, 0px) scale(1)");
		root.dispatchEvent(pointer("pointerup", 200, 200));
	});

	it("toLocal reads the pan: the temp wire's free end tracks the pointer", () => {
		const { root } = load(800, 600, oversized());
		const layer = root.querySelector<HTMLElement>(".layer")!;
		layer.dispatchEvent(pointer("pointerdown", 400, 300));
		root.dispatchEvent(pointer("pointermove", 360, 270));
		root.dispatchEvent(pointer("pointerup", 360, 270));

		const pin = layer.querySelector<HTMLElement>(".pin.pin-out")!;
		expect(pin.dataset.node).toBe("n1");
		pin.dispatchEvent(pointer("pointerdown", 500, 350));
		pin.dispatchEvent(pointer("pointermove", 560, 380));
		const temp = root.querySelector<SVGPathElement>("path.wire-temp")!;
		// startWire's free end is toLocal(560, 380): root rect is (0,0) under
		// happy-dom, pan is (−40, −30), scale 0.45 — a scale-only toLocal
		// would point at (560/0.45, 380/0.45) and miss the cursor by the pan.
		const end = temp.getAttribute("d")!.split(" ").slice(-2).map(Number);
		expect(end[0]).toBeCloseTo((560 + 40) / 0.45);
		expect(end[1]).toBeCloseTo((380 + 30) / 0.45);
		pin.dispatchEvent(pointer("pointerup", 560, 380));
		expect(root.querySelector("path.wire-temp")).toBeNull();
	});

	it("the DEV probe rings: fit truth per load, gestures claimed", () => {
		const { root } = load(800, 600, oversized());
		const probe = window.__htdPanProbe!;
		// The guard-load instrument: the flagship graph lands at the 0.45
		// floor — nodes, scale, floored flag, extents, one entry per load.
		expect(probe.fits.at(-1)).toEqual({
			nodes: 2,
			edges: 0,
			scale: 0.45,
			floored: true,
			maxX: 2170,
			maxY: 1460,
		});
		const layer = root.querySelector<HTMLElement>(".layer")!;
		layer.dispatchEvent(pointer("pointerdown", 400, 300));
		root.dispatchEvent(pointer("pointermove", 360, 270));
		root.dispatchEvent(pointer("pointerup", 360, 270));
		const downs = probe.events.filter((e) => e.type === "pointerdown");
		expect(downs.at(-1)).toMatchObject({
			type: "pointerdown",
			target: "div.layer",
			claimed: "pan",
		});
		expect(probe.report()).toContain("div.layer");
	});
});
