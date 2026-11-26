// The Board's scene suite (008 P7.4): the views against the real update —
// the gate and Escape (D13), the status plate's states (R4/R6/R9), the roll
// cell, the W1 integrity bands, the W14 income line, the honest "—" (W7),
// the banner on a wave change and its arrival banner (D7), the refusal
// toast (W4), and the flap cell's one label. The D7 sampled highlight is
// pinned below against its token. The fold mechanics themselves are the
// element's (views/flap.test.ts).

import {
	all,
	Command,
	click,
	expect,
	expectAll,
	expectIgnored,
	given,
	keydown,
	Mount,
	role,
	Subscription,
	scene,
	selector,
	text,
} from "foldkit/scene";
import { describe, test, expect as vexpect, vi } from "vitest";
import { ArmPlacement, ClearPlacement } from "../arena/channel";
import { ArenaMount, MiniatureArenaMount } from "../arena/mount";
import { EditorMount } from "../editor/mount";
import { HoldBanner, HoldToast, init, update, view } from "../main";
import { type HudSummaryRow, Message } from "../message";
import { MOTION, RUST } from "../tokens";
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
			// The six counter values read "—": income among them.
			expectAll(all.text("—")).toHaveCount(6),
			expect(text("+42")).toBeAbsent(),
			// The honest dash carries no W1 band (008 P7.5).
			expect(selector(".counter-danger")).toBeAbsent(),
			expect(selector(".counter-warn")).toBeAbsent(),
			// The graticule hides until there is a world (008 P7.5, Inigo).
			expect(selector(".tick-scale")).toBeAbsent(),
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
