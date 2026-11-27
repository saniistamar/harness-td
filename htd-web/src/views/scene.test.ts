// The Board's scene suite (008 P7.4): the views against the real update —
// the gate and Escape (D13), the status plate's states (R4/R6/R9), the roll
// cell, the W1 integrity bands, the W14 income line, the honest "—" (W7),
// the banner on a wave change and its arrival banner (D7), the refusal
// toast (W4), and the flap cell's one label. The D7 sampled highlight is
// pinned below against its token. The fold mechanics themselves are the
// element's (views/flap.test.ts).

import {
	Command,
	click,
	expect,
	expectIgnored,
	given,
	keydown,
	Mount,
	role,
	type SceneSimulation,
	Subscription,
	scene,
	selector,
	text,
} from "foldkit/scene";
import { createGenerator } from "unocss";
import { describe, test, expect as vexpect, vi } from "vitest";
import config from "../../uno.config";
import { ArmPlacement, ClearPlacement } from "../arena/channel";
import { ArenaMount, MiniatureArenaMount } from "../arena/mount";
import { EditorMount } from "../editor/mount";
import { HoldBanner, HoldToast, init, update, view } from "../main";
import { type GameEventRow, type HudSummaryRow, Message } from "../message";
import { BOARD, MOTION, RUST } from "../tokens";
import { sampleHighlight } from "./board";
import { stripView } from "./strip";

const base = init().model;

const summary = (overrides: Partial<HudSummaryRow> = {}): HudSummaryRow => ({
	...base.hud,
	wave: 7,
	tick: 400,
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
	],
	counters: { integrity: 100, resource: 30, kills: 4, waveKills: 2 },
	highest: 9,
	incomePerMin: null,
	degraded: false,
	stale: false,
	restarts: 0,
	...overrides,
});

const connected = (hud: HudSummaryRow = summary()) => ({
	model: {
		...base,
		status: {
			_tag: "Connected",
			identity: "abc123def45678",
		} as typeof base.status,
		hud,
	},
});

describe("the gate", () => {
	test("reports closed while spectating and opens the workspace on click", () => {
		scene(
			{ update, view },
			given(base),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			expect(selector("main [aria-expanded]")).toHaveAttr(
				"aria-expanded",
				"false",
			),
			expect(text("play — manual override")).toExist(),
			click(selector("main [aria-expanded]")),
			Command.resolve(ArmPlacement, Message.CompletedPlacementArm()),
			// The keyed swap unmounts the stage arena and mounts the
			// workspace's miniature + editor (R15a) — resolve both.
			Mount.resolveAll([MiniatureArenaMount, Message.CompletedPlacementArm()]),
			Mount.resolveAll([EditorMount, Message.LibraryChanged({ entries: [] })]),
			// The keyed swap unmounted the stage arena — acknowledge it.
			Mount.expectEnded(ArenaMount),
			expect(text("close override")).toExist(),
			expect(selector("main [aria-expanded]")).toHaveAttr(
				"aria-expanded",
				"true",
			),
		);
	});

	test("Escape closes the workspace; the gate reports closed again", () => {
		scene(
			{ update, view },
			given(base),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			click(selector("main [aria-expanded]")),
			Command.resolve(ArmPlacement, Message.CompletedPlacementArm()),
			Mount.resolveAll([MiniatureArenaMount, Message.CompletedPlacementArm()]),
			Mount.resolveAll([EditorMount, Message.LibraryChanged({ entries: [] })]),
			Mount.expectEnded(ArenaMount),
			expect(text("close override")).toExist(),
			keydown(selector("main"), "Escape"),
			Command.resolve(ClearPlacement, Message.CompletedPlacementClear()),
			// Escape swapped the wrapper back: the workspace's mounts ended
			// and the stage arena remounted (R15a's return beat).
			Mount.expectEnded(MiniatureArenaMount),
			Mount.expectEnded(EditorMount),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			expect(text("play — manual override")).toExist(),
			expect(selector("main [aria-expanded]")).toHaveAttr(
				"aria-expanded",
				"false",
			),
		);
	});

	test("Escape does nothing while spectating", () => {
		scene(
			{ update, view },
			given(base),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			keydown(selector("main"), "Escape"),
			expectIgnored(),
			expect(text("play — manual override")).toExist(),
		);
	});
});

describe("the status plate", () => {
	test("connected reads the identity, calm (R9)", () => {
		scene(
			{ update, view },
			given(base),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			Subscription.emit(Message.Connected({ identity: "abc123def45678" })),
			expect(text("connected abc123def4…")).toExist(),
			expect(text("connected abc123def4…")).toBeVisible(),
		);
	});

	test("transport-stale rides the heartbeat flag, not a transaction (R9)", () => {
		scene(
			{ update, view },
			given(base),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			Subscription.emit(Message.Connected({ identity: "abc123def45678" })),
			Subscription.emit(Message.StaleChanged({ stale: true })),
			expect(text("connected abc123def4… · transport stale")).toExist(),
			Subscription.emit(Message.StaleChanged({ stale: false })),
			expect(text("connected abc123def4… · transport stale")).toBeAbsent(),
		);
	});

	test("a transport drop announces itself amber (the plate, not the veil)", () => {
		scene(
			{ update, view },
			given(base),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			Subscription.emit(Message.Connected({ identity: "abc123def45678" })),
			Subscription.emit(Message.Disconnected({ reason: "socket closed" })),
			expect(text("transport stale — socket closed")).toExist(),
			// The veil rides too (W8) — R6's cannot-reach is the state that
			// stays veil-free.
			expect(text("reconnecting — the board holds")).toExist(),
		);
	});

	test("cannot-reach names the remedy and lifts the veil (R6, R11)", () => {
		scene(
			{ update, view },
			given(base),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			Subscription.emit(Message.Disconnected({ reason: "socket closed" })),
			Subscription.emit(Message.CannotReach({ reason: "connection refused" })),
			expect(
				text(
					"cannot reach the world — the arena is unreachable right now; reload to try again",
				),
			).toExist(),
			// R6: cannot-reach is veil-free; the veil rests hidden, not gone
			// (the show class toggles so the fade runs both ways).
			expect(text("reconnecting — the board holds")).not.toBeVisible(),
		);
	});

	test("oracle-degraded carries its line beside the connection truth (006 D4)", () => {
		const model = connected(summary({ degraded: true })).model;
		scene(
			{ update, view },
			given(model),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			expect(text("oracle degraded — random fallback")).toExist(),
			expect(text("connected abc123def4…")).toExist(),
		);
	});

	test("a dead process is one line per dead process (R4)", () => {
		scene(
			{ update, view },
			given(base),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			Subscription.emit(Message.ProcessDied({ name: "arena" })),
			Subscription.emit(Message.ProcessDied({ name: "editor" })),
			expect(text("dead process: arena")).toExist(),
			expect(text("dead process: editor")).toExist(),
		);
	});
});

describe("the roll cell", () => {
	test("an untouched NONE roll renders the honest dash; a roll runs hot", () => {
		const hot = connected(
			summary({
				modifier: {
					event: { tag: "Surge" },
					spawnIntervalMult: 1.6,
					hpMult: 1,
					speedMult: 1,
					mixShift: [0, 0, 0],
					elites: false,
				},
			}),
		).model;
		scene(
			{ update, view },
			given(base),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			Subscription.emit(Message.Connected({ identity: "abc" })),
			Subscription.emit(
				Message.GotGameChange({ summary: summary(), events: [] }),
			),
			expect(role("img", { name: "roll —" })).toExist(),
			Subscription.emit(
				Message.GotGameChange({ summary: hot.hud, events: [] }),
			),
			expect(role("img", { name: "roll SURGE" })).toExist(),
			expect(role("img", { name: "roll —" })).toBeAbsent(),
		);
	});

	test("the roll grammar speaks the module's voice (the five lines)", () => {
		const line = (tag: string, mults: Record<string, number | boolean>) =>
			connected(
				summary({
					modifier: {
						event: { tag: tag as "None" | "Surge" | "Armored" | "Swarm" },
						spawnIntervalMult: 1,
						hpMult: 1,
						speedMult: 1,
						mixShift: [0, 0, 0],
						elites: false,
						...mults,
					},
				}),
			).model;
		scene(
			{ update, view },
			given(base),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			Subscription.emit(Message.Connected({ identity: "abc" })),
			Subscription.emit(
				Message.GotGameChange({
					summary: line("Surge", { spawnIntervalMult: 1.6 }).hud,
					events: [],
				}),
			),
			expect(role("img", { name: "roll SURGE" })).toExist(),
			Subscription.emit(
				Message.GotGameChange({
					summary: line("Swarm", { speedMult: 1.3 }).hud,
					events: [],
				}),
			),
			expect(role("img", { name: "roll SWARM" })).toExist(),
			Subscription.emit(
				Message.GotGameChange({
					summary: line("Armored", { hpMult: 1.4, speedMult: 0.75 }).hud,
					events: [],
				}),
			),
			expect(role("img", { name: "roll ARMORED" })).toExist(),
		);
	});
});

describe("the counters", () => {
	test("W1: the integrity counter alone takes the bands off the mirrored max", () => {
		const warned = connected(
			summary({
				counters: {
					integrity: RUST.integrityMax * 0.5,
					resource: 30,
					kills: 0,
					waveKills: 0,
				},
			}),
		).model;
		const doomed = connected(
			summary({
				counters: {
					integrity: RUST.integrityMax * 0.25,
					resource: 30,
					kills: 0,
					waveKills: 0,
				},
			}),
		).model;
		scene(
			{ update, view },
			given(base),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			Subscription.emit(Message.Connected({ identity: "abc" })),
			// At the boundary the warn band takes the counter...
			Subscription.emit(
				Message.GotGameChange({ summary: warned.hud, events: [] }),
			),
			expect(selector(".counter-warn")).toExist(),
			expect(selector(".counter-danger")).toBeAbsent(),
			// ...and at or under the danger band the counter crosses over.
			Subscription.emit(
				Message.GotGameChange({ summary: doomed.hud, events: [] }),
			),
			expect(selector(".counter-danger")).toExist(),
			expect(selector(".counter-warn")).toBeAbsent(),
		);
	});

	test("W14: the income counter reads the feed's window, per minute", () => {
		const earning = connected(summary({ incomePerMin: 42 })).model;
		scene(
			{ update, view },
			given(base),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			Subscription.emit(Message.Connected({ identity: "abc" })),
			Subscription.emit(
				Message.GotGameChange({ summary: earning.hud, events: [] }),
			),
			expect(text("+42")).toExist(),
		);
	});

	test("W7: no world yet — every cell reads the honest dash", () => {
		scene(
			{ update, view },
			given(base),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			expect(role("img", { name: "wave —" })).toExist(),
			expect(role("img", { name: "roll —" })).toExist(),
			// The seven counter cells read the dash; the stopwatch's four
			// cells carry it as the fold's value; the records column's
			// empty journal and split list join (018 P6.3).
			expect(selector(".board-counters")).toContainText("—"),
			expect(selector(".clock-cells htd-flap")).toHaveAttr("value", "—"),
			expect(selector(".journal-rows")).toContainText("—"),
			expect(selector(".journal-splits")).toContainText("—"),
			expect(text("+42")).toBeAbsent(),
			expect(selector(".counter-danger")).toBeAbsent(),
			expect(selector(".counter-warn")).toBeAbsent(),
		);
	});
});

describe("the banner and the toast", () => {
	test("a wave change folds the banner (W10)", () => {
		scene(
			{ update, view },
			given(connected(summary({ wave: 7 })).model),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			Subscription.emit(
				Message.GotGameChange({ summary: summary({ wave: 8 }), events: [] }),
			),
			expect(role("status", { name: "wave 8" })).toExist(),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({ main: "wave 8", sub: "" }),
			),
			expect(role("status", { name: "wave 8" })).toBeAbsent(),
		);
	});

	test("the arrival banner states the wave, the roll, and the restarts (D7)", () => {
		const next = summary({
			wave: 9,
			restarts: 1,
			modifier: {
				event: { tag: "Surge" },
				spawnIntervalMult: 1.6,
				hpMult: 1,
				speedMult: 1,
				mixShift: [0, 0, 0],
				elites: false,
			},
		});
		// The arm rides in on the given model (Applied sets it; the arm's
		// own scene dance is the story suite's): the first summary after the
		// arm states the wave, the roll, and the restarts — then consumes
		// the arm.
		scene(
			{ update, view },
			given({ ...connected(summary({ wave: 8 })).model, arrivalPending: true }),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			Subscription.emit(Message.GotGameChange({ summary: next, events: [] })),
			expect(role("status", { name: "wave 9" })).toExist(),
			expect(text("surge — spawns ×1.6 slower · restarts 1")).toExist(),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "wave 9",
					sub: "surge — spawns ×1.6 slower · restarts 1",
				}),
			),
		);
	});

	test("a refusal toasts with its code badge (W4)", () => {
		const refusal = {
			code: "E_CYCLE",
			text: "the graph cycles",
			validation: true,
		};
		scene(
			{ update, view },
			given(base),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			Subscription.emit(Message.Connected({ identity: "abc" })),
			Subscription.emit(Message.RefusedResetWorld({ refusals: [refusal] })),
			expect(text("the graph cycles")).toExist(),
			expect(text("E_CYCLE")).toExist(),
			Command.resolve(
				HoldToast,
				Message.CompletedToastHold({ refusals: [refusal] }),
			),
			expect(text("the graph cycles")).toBeAbsent(),
		);
	});
});

describe("the flap cells", () => {
	test("the flap cells carry one label each (P7.3)", () => {
		scene(
			{ update, view },
			given(connected(summary({ wave: 7 })).model),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			expect(role("img", { name: "wave 7" })).toExist(),
			expect(role("img", { name: "roll —" })).toExist(),
			expect(role("img", { name: "live" })).toExist(),
		);
	});
});

describe("the D7 sampled highlight", () => {
	test("samples no faster than its token and applies only changes", () => {
		vi.useFakeTimers();
		// One read per sample tick: n1, n2, n2 again, then none.
		const reads = ["n1", "n2", "n2", null];
		let tick = 0;
		const applied: Array<string | null> = [];
		const handle = sampleHighlight(
			() => reads[Math.min(tick++, reads.length - 1)] ?? null,
			(id) => applied.push(id),
		);
		// Under the token: nothing applies.
		vi.advanceTimersByTime(MOTION.highlightMs - 1);
		vexpect(applied).toEqual([]);
		// At the token: the first change applies.
		vi.advanceTimersByTime(1);
		vexpect(applied).toEqual(["n1"]);
		// The next tick reads n2 — a distinct value applies; the tick after
		// reads n2 again and changes nothing.
		vi.advanceTimersByTime(MOTION.highlightMs);
		vexpect(applied).toEqual(["n1", "n2"]);
		vi.advanceTimersByTime(MOTION.highlightMs);
		vexpect(applied).toEqual(["n1", "n2"]);
		vi.advanceTimersByTime(MOTION.highlightMs);
		vexpect(applied).toEqual(["n1", "n2", null]);
		window.clearInterval(handle);
		vi.useRealTimers();
	});
});

// The strip (the workspace's compact Board, D13) reads the same model: the
// scene pins its no-world line and its connection truth.
describe("the compact strip", () => {
	test("reads the model with the same W7 honesty", () => {
		scene(
			{
				update,
				view: (model, h) => ({
					title: "strip",
					body: stripView(model, h),
				}),
			},
			given(base),
			expect(text("no world yet")).toExist(),
			expect(text("connecting")).toExist(),
		);
	});
});

// ---- the P10 fix pass (the P10.4 finish review's five) ----

type VNode = {
	sel?: string | undefined;
	data?:
		| {
				props?: Record<string, unknown>;
		  }
		| undefined;
	children?: Array<VNode | string> | undefined;
};

/** Every cascade cell's stagger position in the tree (the letter cells
 *  only — the word gaps carry none). */
const cascadePositions = (node: VNode | string, into: number[]): void => {
	if (typeof node === "string") return;
	if (node.sel === "htd-flap") {
		const index = node.data?.props?.cascadeIndex;
		if (typeof index === "number") into.push(index);
	}
	for (const child of node.children ?? []) cascadePositions(child, into);
};

const css = async (token: string): Promise<string> => {
	const uno = await createGenerator(config);
	return (await uno.generate(new Set([token]))).css;
};

/** The banner line's stagger positions: one per letter cell. */
const linePositions = (line: string): number[] =>
	[...line]
		.map((ch, i) => (ch === " " ? null : i))
		.filter((v): v is number => v !== null);

describe("the P10 fix pass (the finish review's five)", () => {
	test("the stacked strip keeps the gate reachable: wrap, full-row counters, flexing status, the plate unbroken (F1)", async () => {
		// The gate's second seat answers at the stacked breakpoint: with the
		// workspace open, the strip's gate closes back to spectate.
		scene(
			{ update, view },
			given(base),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			click(selector("main [aria-expanded]")),
			Command.resolve(ArmPlacement, Message.CompletedPlacementArm()),
			Mount.resolveAll([MiniatureArenaMount, Message.CompletedPlacementArm()]),
			Mount.resolveAll([EditorMount, Message.LibraryChanged({ entries: [] })]),
			Mount.expectEnded(ArenaMount),
			click(selector(".strip [aria-expanded]")),
			Command.resolve(ClearPlacement, Message.CompletedPlacementClear()),
			Mount.expectEnded(MiniatureArenaMount),
			Mount.expectEnded(EditorMount),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			expect(text("play — manual override")).toExist(),
		);
		// The stacked truth (≤900px, the 390px face): the reflow rules ride
		// the board-down media query.
		const wrap = await css("board-down:strip-narrow");
		vexpect(wrap).toContain(`@media (max-width: ${BOARD.breakpointPx}px)`);
		vexpect(wrap).toContain("flex-wrap:wrap");
		vexpect(wrap).toContain("row-gap:4px");
		const counters = await css("board-down:strip-counters-narrow");
		vexpect(counters).toContain("@media");
		vexpect(counters).toContain("flex-basis:100%");
		const status = await css("board-down:strip-status-narrow");
		vexpect(status).toContain("@media");
		vexpect(status).toContain("flex:1");
		vexpect(status).toContain("margin-left:0");
		// The wordmark never breaks mid-name.
		const plate = await css("strip-plate");
		vexpect(plate).toContain("white-space:nowrap");
	});

	test("the mini's banner budget takes the plain plate past its 13 cells (F2)", () => {
		// The swap line (21 chars) is the push payoff over the miniature:
		// past 13 cells the mini stage demotes to the plain mono plate
		// (~218px in the 314px frame) — no clipped cascade.
		const swapEvent: GameEventRow = {
			seq: 1,
			kind: "swapped",
			id: "1",
			enemyKind: "",
			x: 0,
			y: 0,
			tick: 400,
			at: 0,
			integrityDelta: 0,
		};
		scene(
			{ update, view },
			given(base),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			click(selector("main [aria-expanded]")),
			Command.resolve(ArmPlacement, Message.CompletedPlacementArm()),
			Mount.resolveAll([MiniatureArenaMount, Message.CompletedPlacementArm()]),
			Mount.resolveAll([EditorMount, Message.LibraryChanged({ entries: [] })]),
			// The keyed swap unmounted the stage arena — acknowledge it.
			Mount.expectEnded(ArenaMount),
			Subscription.emit(
				Message.GotGameChange({ summary: summary(), events: [swapEvent] }),
			),
			expect(text("module 1 program live")).toExist(),
			expect(selector(".mini-col .banner-plain")).toExist(),
			// No cascade cells over the mini: the line reads one plate.
			expect(selector(".mini-col .banner-cells htd-flap")).toBeAbsent(),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "module 1 program live",
					sub: "",
				}),
			),
			// A short line still cascades over the mini: the budget is a
			// budget, not a blanket.
			Subscription.emit(
				Message.GotGameChange({ summary: summary({ wave: 8 }), events: [] }),
			),
			expect(role("status", { name: "wave 8" })).toExist(),
			expect(selector(".mini-col .banner-cells htd-flap")).toExist(),
			expect(selector(".mini-col .banner-plain")).toBeAbsent(),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({ main: "wave 8", sub: "" }),
			),
		);
	});

	test("the roll cell's seat: flap-xs floors at five letters (F3)", async () => {
		// 60px seats a five-letter roll (Saira Condensed 600 at 14px,
		// 0.05em tracking, 14px padding) — the cell no longer shrink-to-fits
		// its padding and center-clip "SURGE" to "RG". The roster's xs
		// cells keep their own 64px floor.
		const xs = await css("flap-xs");
		vexpect(xs).toContain("min-width:60px");
	});

	test("one right edge: the board rows space label and cell apart (F4)", async () => {
		const row = await css("board-row");
		vexpect(row).toContain("justify-content:space-between");
	});

	test("back-to-back banners seat a held cell at every stagger position (F5)", () => {
		// The keyed remount swaps in fresh cells; each arms the cascade
		// hold (pinned at the element in views/flap.test.ts — the hold
		// class is the element's imperative arm, so the scene sees the
		// arming through its coverage: every stagger position of the new
		// banner seats exactly one cascade cell, and every cascade cell
		// holds. No position is left blank.
		const steps = (wave: number) => {
			const line = `wave ${wave}`;
			const indices: number[] = [];
			return [
				Subscription.emit(
					Message.GotGameChange({
						summary: summary({ wave }),
						events: [],
					}),
				),
				(simulation: SceneSimulation<typeof base, Message>) => {
					cascadePositions(simulation.html, indices);
					vexpect(
						indices,
						`banner ${line}: every stagger position held`,
					).toEqual(linePositions(line));
					return simulation;
				},
				Command.resolve(
					HoldBanner,
					Message.CompletedBannerHold({ main: line, sub: "" }),
				),
			];
		};
		scene(
			{ update, view },
			given(connected(summary({ wave: 7 })).model),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			...steps(8),
			...steps(9),
		);
	});
});
