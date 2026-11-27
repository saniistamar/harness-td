// The safelist guard (008 P7.2, D12): one build-time proof that every class
// name the views can compose at run time has a rule. The suite renders the
// views over the models each state family produces (the plate's states, the
// roster's, the banner's, the W7 world-less face, the open gate), walks the
// rendered vnode tree for every class token, folds in the class list the
// flap element builds imperatively (happy-dom upgrades the real element),
// and asks the UnoCSS generator for each token. A token that generates no
// CSS fails the suite — a composed class name the safelist missed would
// ship unstyled.

import { readFileSync } from "node:fs";
import { Option } from "effect";
import type { HtmlBuilder } from "foldkit/html";
import { inertHtml } from "foldkit/html";
import { createGenerator } from "unocss";
import { describe, expect, test } from "vitest";

import config from "../uno.config";
import { Editor } from "./editor/editor";
import { init, view } from "./main";
import type { HudSummaryRow, Message } from "./message";
import { FLAP_TAG } from "./views/flap";

type VNode = {
	data?: {
		class?: Record<string, boolean>;
		attrs?: Record<string, unknown>;
	};
	children?: Array<VNode | string>;
};

/** Every class token in the tree: split the composed strings, read the
 *  class module's keys, skip everything that is not a class. */
const tokensOf = (node: VNode | string, into: Set<string>): void => {
	if (typeof node === "string") return;
	const cls = node.data?.class;
	if (cls) {
		for (const [name, on] of Object.entries(cls)) {
			if (on) {
				for (const part of name.split(/\s+/)) {
					if (part.length > 0) into.add(part);
				}
			}
		}
	}
	const attr = node.data?.attrs?.class;
	if (typeof attr === "string") {
		for (const part of attr.split(/\s+/)) {
			if (part.length > 0) into.add(part);
		}
	}
	for (const child of node.children ?? []) tokensOf(child, into);
};

const base = init().model;

const summary = (overrides: Partial<HudSummaryRow> = {}): HudSummaryRow => ({
	...base.hud,
	// Late in the wave: the graticule's hot tail runs (ticks past 9 of 12).
	tick: 1150,
	wave: 7,
	modifier: null,
	roster: [
		{
			id: 1,
			x: 0,
			y: 0,
			targetMode: "nearest",
			restarting: false,
			program: "live",
		},
		{
			id: 2,
			x: 1,
			y: 1,
			targetMode: "strongest",
			restarting: true,
			program: "staged",
		},
		{
			id: 3,
			x: 2,
			y: 2,
			targetMode: "nearest",
			restarting: false,
			program: "idle",
		},
	],
	counters: { integrity: 40, resource: 30, kills: 4, waveKills: 2 },
	highest: 9,
	incomePerMin: 42,
	degraded: false,
	stale: false,
	restarts: 0,
	// The slot marks' two states ride the connected families: slot 1
	// refills at tick 24, the rest ready or waiting (018 P6.2).
	elapsedTicks: 900,
	runOrdinal: 1,
	budget: 48,
	slots: 5,
	slotReady: [0, 24, 0, 36, 0],
	ownedTechs: ["energy1", "beam"],
	energy: { live: 10, reserved: 2, cap: 20 },
	...overrides,
});

const status = (tag: string, extra: Record<string, unknown> = {}) =>
	({ _tag: tag, ...extra }) as typeof base.status;

/** One model per state family the views compose from. */
const MODELS: Array<{ name: string; model: typeof base }> = [
	{ name: "the boot face", model: base },
	{
		name: "connected, calm, world alive",
		model: {
			...base,
			status: status("Connected", { identity: "abc123def45678" }),
			hud: summary(),
		},
	},
	{
		name: "connected, stale, degraded, dead processes",
		model: {
			...base,
			status: status("Connected", { identity: "abc123def45678" }),
			hud: summary({
				stale: true,
				degraded: true,
				// The W1 danger band is a live-world reading only.
				counters: { integrity: 20, resource: 30, kills: 4, waveKills: 2 },
			}),
			deadProcesses: ["arena", "editor"],
		},
	},
	{
		name: "transport stale with the veil up",
		model: {
			...base,
			status: status("TransportStale", { reason: "socket closed" }),
			veil: true,
			hud: summary({ stale: true }),
		},
	},
	{
		name: "cannot reach, veil-free",
		model: {
			...base,
			status: status("CannotReach", { reason: "connection refused" }),
			hud: summary({ degraded: true }),
		},
	},
	{
		name: "a short banner over a loss flash and a toast",
		model: {
			...base,
			status: status("Connected", { identity: "abc123def45678" }),
			hud: summary({
				wave: 9,
				restarts: 1,
				incomePerMin: null,
				modifier: {
					event: { tag: "Surge" },
					spawnIntervalMult: 1.6,
					hpMult: 1,
					speedMult: 1,
					mixShift: [0, 0, 0],
					elites: false,
				},
			}),
			banner: Option.some({
				main: "wave 9",
				sub: "surge — spawns ×1.6 slower · restarts 1",
			}),
			lossFlash: true,
			toast: Option.some([
				{ code: "E_CYCLE", text: "the graph cycles", validation: true },
				{ code: "", text: "network unreachable", validation: false },
			]),
		},
	},
	{
		name: "a long banner reads as the plain plate",
		model: {
			...base,
			status: status("Connected", { identity: "abc123def45678" }),
			hud: summary({ incomePerMin: 7 }),
			banner: Option.some({
				main: "wave lost — the tower rebuilds against the surge",
				sub: "restarts: 2",
			}),
		},
	},
	{
		name: "the records column dressed: journal rows, splits, slot marks",
		model: {
			...base,
			status: status("Connected", { identity: "abc123def45678" }),
			hud: summary({
				wave: 5,
				runOrdinal: 1,
				ownedTechs: ["energy1", "mod1", "beam"],
				energy: { live: 14, reserved: 4, cap: 24 },
			}),
			journal: [
				{
					id: 1,
					tick: 900,
					kind: "wave_clear",
					text: "wave 4 cleared · tick 900 · swarm-line ×2 · fast ×1",
				},
				{
					id: 2,
					tick: 960,
					kind: "load_refused",
					text: "module 1 load refused · E_ENERGY: program draws 20 over a cap of 18",
				},
				{
					id: 3,
					tick: 965,
					kind: "agent",
					text: "The front arc eats the beam. A grenade branch goes in next load.",
				},
			],
			journalCursor: 3,
			splits: [
				{ id: 1, run: 1, wave: 1, clearTick: 780, restarts: 0 },
				{ id: 2, run: 1, wave: 2, clearTick: 1560, restarts: 1 },
				{ id: 3, run: 1, wave: 3, clearTick: 2340, restarts: 1 },
			],
			splitCursor: 3,
		},
	},
	{
		name: "the workspace gate open",
		model: {
			...base,
			mode: { _tag: "Play" } as typeof base.mode,
			status: status("Connected", { identity: "abc123def45678" }),
			hud: summary({ wave: 2 }),
		},
	},
	{
		name: "the workspace dressed: banner over the miniature, toast at the rail",
		model: {
			...base,
			mode: { _tag: "Play" } as typeof base.mode,
			status: status("Connected", { identity: "abc123def45678" }),
			hud: summary({ wave: 3, incomePerMin: 42, restarts: 1 }),
			banner: Option.some({ main: "module 1 program live", sub: "" }),
			toast: Option.some([
				{ code: "E_CYCLE", text: "the graph cycles", validation: true },
			]),
			placing: true,
			library: [{ name: "guard-rewrite", savedAt: 1 }],
			saveName: "my line",
		},
	},
];

/** The class list the flap element builds imperatively — happy-dom upgrades
 *  the real element, the props drive a fold and a cascade cell, and the
 *  element's own composition joins the extracted set. */
const elementTokens = (): Set<string> => {
	const tokens = new Set<string>();
	const shape = (): HTMLElement & {
		value: string;
		cascadeIndex: number | undefined;
	} =>
		document.createElement(FLAP_TAG) as HTMLElement & {
			value: string;
			cascadeIndex: number | undefined;
		};
	const plain = shape();
	plain.value = "07";
	document.body.append(plain);
	plain.value = "08";
	const cascade = shape();
	cascade.value = "w";
	cascade.cascadeIndex = 2;
	document.body.append(cascade);
	cascade.value = "x";
	for (const cell of [plain, cascade]) {
		for (const node of [cell, ...cell.querySelectorAll<HTMLElement>("*")]) {
			for (const name of node.classList) tokens.add(name);
		}
	}
	return tokens;
};

/** The class list the editor process builds imperatively (P9.4: the
 *  styles moved into UnoCSS, so the editor's composed names carry the same
 *  build-time proof). The real Editor mounts in happy-dom, drives every
 *  state family — nodes of both groups, the decide consult badge, the
 *  move charge, a wired literal (the disabled state), every W4 status, a
 *  selected node, an executing node, wires of all three kinds — and its
 *  DOM joins the extracted set. The wrapper carries the workspace class,
 *  the scope setMoveCharge reads. */
const editorTokens = (): Set<string> => {
	const tokens = new Set<string>();
	const workspace = document.createElement("div");
	workspace.className = "workspace";
	const area = document.createElement("div");
	area.className = "editor-area";
	workspace.append(area);
	document.body.append(workspace);
	const editor = new Editor(area);
	// The walk runs after every state flip: the status rail REPLACES its
	// spans per state, so only the last call's classes would survive a
	// single walk.
	const walk = (): void => {
		for (const node of [
			workspace,
			...workspace.querySelectorAll<HTMLElement>("*"),
			...workspace.querySelectorAll<SVGElement>("*"),
		]) {
			for (const name of node.classList) tokens.add(name);
		}
	};
	editor.loadProgram({
		version: 1,
		nodes: [
			{ id: "n1", type: "flow.start", x: 24, y: 24 },
			{
				id: "n2",
				type: "flow.move",
				x: 214,
				y: 24,
				fields: { tx: 100, ty: 0 },
			},
			{ id: "n3", type: "flow.wait", x: 404, y: 24, fields: { t: 10 } },
			{
				id: "n4",
				type: "decide.choice",
				x: 594,
				y: 24,
				fields: { instructions: "ask", options: ["press", "hold"] },
			},
			{
				id: "n5",
				type: "value.random",
				x: 24,
				y: 174,
				fields: { min: 0, max: 100 },
			},
			{ id: "n6", type: "flow.if", x: 214, y: 174 },
		],
		edges: [
			{ from: { node: "n1", pin: "next" }, to: { node: "n2", pin: "in" } },
			{ from: { node: "n2", pin: "next" }, to: { node: "n3", pin: "in" } },
			{ from: { node: "n3", pin: "next" }, to: { node: "n4", pin: "in" } },
			// A number wire and a bool wire: all three kinds compose — and
			// n6's cond is a WIRED literal, so its control renders the
			// disabled state.
			{ from: { node: "n5", pin: "out" }, to: { node: "n6", pin: "cond" } },
		],
	});
	editor.addNode("flow.fire");
	editor.addNode("value.add");
	editor.addNode("value.random");
	editor.setHighlight("n1");
	// A node click selects — the selection family composes (node-selected,
	// and the wires' wire-selected through applySelection).
	workspace
		.querySelector<HTMLElement>(".node[data-id='n1']")
		?.dispatchEvent(new PointerEvent("pointerdown"));
	walk();
	editor.showStatus("pending");
	walk();
	editor.showStatus("pushed");
	walk();
	editor.showStatus("danger");
	walk();
	editor.showStatus("idle");
	walk();
	// The issues state carries the invalid-node tint and the err lines.
	editor.showStatus("issues", [
		{ code: "E_CYCLE", message: "the graph cycles", nodeId: "n1" },
	]);
	editor.setMoveCharge(3);
	walk();
	return tokens;
};

describe("the safelist guard", () => {
	test("every composed class name generates CSS", async () => {
		// The builder the views take is message-typed; inertHtml's universe
		// is `never`, which carries every attribute constructor unchanged.
		const h = inertHtml as unknown as HtmlBuilder<Message>;
		const tokens = elementTokens();
		for (const name of editorTokens()) tokens.add(name);
		for (const { model } of MODELS) {
			const rendered = view(model, h);
			tokensOf(rendered.body as VNode, tokens);
		}
		const uno = await createGenerator(config);
		const missing: Array<string> = [];
		for (const token of [...tokens].sort()) {
			const { matched } = await uno.generate(new Set([token]));
			if (!matched.has(token)) missing.push(token);
		}
		expect(
			missing,
			"composed class names with no rule — extend the safelist or the rules",
		).toEqual([]);
		// The guard means something only if it saw the composed families.
		for (const probe of [
			"flap-xl",
			"roster-live",
			"roster-staged",
			"roster-idle",
			"slot-ready",
			"slot-refilling",
			"counter-warn",
			"counter-danger",
			"plate-hot",
			"plate-dead",
			"banner-show",
			"veil-show",
			"flash-show",
			"toast-show",
			"gate-open",
			"roll-hot",
			"flap-leaf-fold",
			"flap-under-glint",
			"board-promise",
			"board-down:flap-xl-narrow",
			// The records column's families (018 P6.3/P6.4).
			"journal-row",
			"journal-splits",
			"tree-node",
			"voice-agent",
			"row-danger",
			// The editor's composed families (the walk must have seen them).
			"node-header-flow",
			"node-header-value",
			"node-selected",
			"node-executing",
			"node-invalid",
			"wire-exec",
			"wire-number",
			"wire-hit",
			"field-input",
			"field-list",
			"field-disabled",
			"status-pushed",
			"status-danger",
			"cost",
			"consult",
			"move-charge",
			"workspace",
		]) {
			expect(
				tokens.has(probe),
				`the extraction missed ${probe} — widen the models`,
			).toBe(true);
		}
		// The stylesheet must carry the keyframes the rules animate: the
		// theme's keyframes only emit through `animate-*` utilities, so the
		// theme-layer preflight is the emitter — without it every fold,
		// glint, and fade is dead CSS (008 P7.5).
		const { css } = await uno.generate(tokens);
		for (const name of ["flap-fold", "flap-under", "banner-in", "toast-in"]) {
			expect(
				css.includes(`@keyframes ${name}`),
				`the generated stylesheet carries no @keyframes ${name}`,
			).toBe(true);
		}
		// Class strings must never compose inside a template literal: the
		// source extractor sees the fused token (`stage-veil${...}`), the
		// rule never generates, and this suite's vnode walk cannot see the
		// difference. Compose with an array join instead (008 P7.5).
		for (const file of ["board.ts", "stage.ts", "strip.ts", "crash.ts"]) {
			const src = readFileSync(`src/views/${file}`, "utf8");
			expect(
				src.match(/h\.Class\(`[^`]*\$\{/),
				`${file} fuses a class name into a template literal — compose with an array join`,
			).toBeNull();
		}
	});

	test("the preflight and the theme read the same tokens file", () => {
		// The base preflight the config inlines is the board.css file, not a
		// second copy of it.
		const css = readFileSync("src/styles/board.css", "utf8");
		expect(css).toContain("scrollbar-width: thin");
		expect(css).toContain("var(--htd-amber)");
	});
});
