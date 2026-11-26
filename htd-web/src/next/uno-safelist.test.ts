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

import config from "../../uno.config";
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
		name: "the workspace gate open",
		model: {
			...base,
			mode: { _tag: "Play" } as typeof base.mode,
			status: status("Connected", { identity: "abc123def45678" }),
			hud: summary({ wave: 2 }),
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

describe("the safelist guard", () => {
	test("every composed class name generates CSS", async () => {
		// The builder the views take is message-typed; inertHtml's universe
		// is `never`, which carries every attribute constructor unchanged.
		const h = inertHtml as unknown as HtmlBuilder<Message>;
		const tokens = elementTokens();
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
			"tick-hot",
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
			const src = readFileSync(`src/next/views/${file}`, "utf8");
			expect(
				src.match(/h\.Class\(`[^`]*\$\{/),
				`${file} fuses a class name into a template literal — compose with an array join`,
			).toBeNull();
		}
	});

	test("the preflight and the theme read the same tokens file", () => {
		// The base preflight the config inlines is the board.css file, not a
		// second copy of it.
		const css = readFileSync("src/next/styles/board.css", "utf8");
		expect(css).toContain("scrollbar-width: thin");
		expect(css).toContain("var(--htd-amber)");
	});
});
