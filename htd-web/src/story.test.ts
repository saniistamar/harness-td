// The shell's story suite (008 P6.5): every update contract of P6.3 and
// P6.4 — the update's consumption of the mapped connection messages (D17,
// R5, R6; the mapping itself is connection.ts, table-pinned in
// shell/connection.test.ts), the counted burst's stale
// plate (R9), the arrival banner (D7), the swap line (008 D8), the W10
// grammar (carried verbatim: a wave or restarts value of zero is unseen),
// the W2/W11 selection rules, the honest push states (W4), and the command
// result trios.

import { Option } from "effect";
import type { StorySimulation } from "foldkit/story";
import { Command, given, message, model, story } from "foldkit/story";
import { modifyFields } from "foldkit/struct";
import { describe, expect, test } from "vitest";
import { ArmPlacement, ClearPlacement } from "./arena/channel";
import {
	ConnectionStatus,
	HoldArrivalArm,
	HoldBanner,
	HoldLossFlash,
	HoldToast,
	init,
	type Model,
	PushState,
	railStatus,
	SettlePush,
	update,
} from "./main";
import {
	type GameEventRow,
	type HudSummaryRow,
	Message,
	type RefusalRow,
} from "./message";
import { PlaceModule, PushProgram } from "./shell/command";
import { ARENA } from "./tokens";

const initial: Model = init().model;

function summary(overrides: Partial<HudSummaryRow> = {}): HudSummaryRow {
	return {
		wave: 1,
		tick: 10,
		modifier: null,
		roster: [],
		counters: { integrity: 100, resource: 30, kills: 0, waveKills: 0 },
		highest: 1,
		incomePerMin: null,
		degraded: false,
		stale: false,
		restarts: 0,
		// 018 P6: the run clock, the wave marks, the owned tree, the pool —
		// the honest zeros (no world, no marks, an empty pool).
		elapsedTicks: 10,
		runOrdinal: 1,
		budget: null,
		slots: null,
		slotReady: [],
		ownedTechs: [],
		energy: { live: 0, reserved: 0, cap: 0 },
		...overrides,
	};
}

const cycleRefusal: RefusalRow = {
	code: "E_CYCLE",
	text: "the graph cycles",
	validation: true,
};
const transportRefusal: RefusalRow = {
	code: "",
	text: "network unreachable",
	validation: false,
};

function event(overrides: Partial<GameEventRow> = {}): GameEventRow {
	return {
		seq: 1,
		kind: "swapped",
		id: "1",
		enemyKind: "",
		x: 0,
		y: 0,
		tick: 10,
		at: 500,
		integrityDelta: 0,
		...overrides,
	};
}

const rosterOf = (ids: Array<number>): HudSummaryRow["roster"] =>
	ids.map((id) => ({
		id,
		x: 0,
		y: 0,
		targetMode: "nearest",
		restarting: false,
		program: "live",
	}));

/** The banner's main line, or "" when no banner holds. */
const bannerMain = (model: Model): string =>
	model.banner._tag === "Some" ? model.banner.value.main : "";

const selectedId = (model: Model): number | null =>
	model.selectedModule._tag === "Some" ? model.selectedModule.value : null;

/** The moduleId the pending PushProgram carries, or 0 when none pends. */
const pendingPushTarget = (
	commands: ReadonlyArray<{
		name: string;
		args?: Record<string, unknown> | undefined;
	}>,
): number => {
	const push = commands.find((command) => command.name === "PushProgram");
	const moduleId = push?.args?.moduleId;
	return typeof moduleId === "number" ? moduleId : 0;
};

// ---- connection status (D17, R6) ----

describe("the connection status", () => {
	test("Connected lands the identity", () => {
		story(
			update,
			given(initial),
			message(Message.Connected({ identity: "abc123def45678" })),
			model((next) => {
				expect(next.status._tag).toBe("Connected");
				expect(
					next.status._tag === "Connected" ? next.status.identity : "",
				).toBe("abc123def45678");
			}),
		);
	});

	test("Reconnected lands connected too — the plate has no reconnected state", () => {
		story(
			update,
			given(initial),
			message(Message.Reconnected({ identity: "abc123def45678" })),
			model((next) => {
				expect(next.status._tag).toBe("Connected");
			}),
		);
	});

	test("Disconnected shows the veil under a transport-stale status", () => {
		story(
			update,
			given(init().model),
			message(Message.Disconnected({ reason: "socket closed" })),
			model((next) => {
				expect(next.status._tag).toBe("TransportStale");
				expect(
					next.status._tag === "TransportStale" ? next.status.reason : "",
				).toBe("socket closed");
				expect(next.veil).toBe(true);
			}),
		);
	});

	test("CannotReach is its own state and never shows the reconnecting veil (R6)", () => {
		story(
			update,
			given(init().model),
			message(Message.CannotReach({ reason: "connect failed: refused" })),
			model((next) => {
				expect(next.status._tag).toBe("CannotReach");
				expect(next.veil).toBe(false);
			}),
		);
	});

	test("FailedSubscription rides as transport-stale", () => {
		story(
			update,
			given(init().model),
			message(Message.FailedSubscription({ reason: "subscription removed" })),
			model((next) => {
				expect(next.status._tag).toBe("TransportStale");
			}),
		);
	});

	test("Applied drops the veil and arms the arrival, bannerless (R5)", () => {
		story(
			update,
			given({
				...initial,
				status: ConnectionStatus.TransportStale({ reason: "socket closed" }),
				veil: true,
			}),
			message(Message.Applied()),
			model((next) => {
				expect(next.veil).toBe(false);
				expect(next.arrivalPending).toBe(true);
				expect(next.banner._tag).toBe("None");
			}),
			Command.expectHas(HoldArrivalArm),
			Command.resolve(HoldArrivalArm, Message.CompletedArrivalArmHold()),
			model((next) => {
				// The arm expired with no summary to consume it — a replay over
				// a frozen world never banners.
				expect(next.arrivalPending).toBe(false);
			}),
		);
	});

	test("a terminal disconnect lifts the veil into CannotReach (R6)", () => {
		story(
			update,
			given({
				...initial,
				status: ConnectionStatus.TransportStale({ reason: "socket closed" }),
				veil: true,
			}),
			message(Message.CannotReach({ reason: "connection closed" })),
			model((next) => {
				expect(next.status._tag).toBe("CannotReach");
				expect(next.veil).toBe(false);
			}),
		);
	});

	test("the stale heartbeat writes only the plate's health (D7)", () => {
		story(
			update,
			given({
				...initial,
				status: ConnectionStatus.Connected({ identity: "abc123def45678" }),
				arrivalPending: true,
			}),
			// The world is paused: no GotGameChange arrives; the heartbeat's
			// clock passes staleMs and ships the flip.
			message(Message.StaleChanged({ stale: true })),
			model((next) => {
				expect(next.hud.stale).toBe(true);
				expect(next.arrivalPending).toBe(true);
			}),
			message(Message.StaleChanged({ stale: false })),
			model((next) => {
				expect(next.hud.stale).toBe(false);
			}),
		);
	});
});

// ---- the change feed and the W10 grammar ----

describe("the change feed into the shell", () => {
	test("the first summary announces nothing; a wave change raises the banner", () => {
		story(
			update,
			given(init().model),
			message(Message.GotGameChange({ summary: summary(), events: [] })),
			model((next) => {
				expect(next.hud.wave).toBe(1);
				expect(next.banner._tag).toBe("None");
			}),
			Command.expectNone(),
			message(
				Message.GotGameChange({ summary: summary({ wave: 2 }), events: [] }),
			),
			model((next) => {
				expect(bannerMain(next)).toBe("wave 2");
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({ main: "wave 2", sub: "" }),
			),
			model((next) => {
				expect(next.banner._tag).toBe("None");
			}),
		);
	});

	test("a restarts increase flashes the loss and banners the rebuild", () => {
		story(
			update,
			given({ ...initial, hud: summary({ restarts: 1 }) }),
			message(
				Message.GotGameChange({
					summary: summary({ restarts: 2 }),
					events: [],
				}),
			),
			model((next) => {
				expect(next.lossFlash).toBe(true);
				expect(bannerMain(next)).toBe("wave lost — the tower rebuilds");
				expect(next.banner._tag === "Some" ? next.banner.value.sub : "").toBe(
					"restarts: 2",
				);
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "wave lost — the tower rebuilds",
					sub: "restarts: 2",
				}),
			),
			Command.resolve(HoldLossFlash, Message.CompletedLossFlashHold()),
			model((next) => {
				expect(next.lossFlash).toBe(false);
			}),
		);
	});

	test("a restarts value of zero is unseen: the first wave's loss beat waits (W10 carried)", () => {
		story(
			update,
			given({ ...initial, hud: summary({ restarts: 0 }) }),
			message(
				Message.GotGameChange({
					summary: summary({ restarts: 1 }),
					events: [],
				}),
			),
			model((next) => {
				expect(next.lossFlash).toBe(false);
			}),
			Command.expectNone(),
		);
	});

	test("the swap line announces a module's program going live (008 D8)", () => {
		story(
			update,
			given({ ...initial, hud: summary() }),
			message(
				Message.GotGameChange({
					summary: summary(),
					events: [event({ seq: 1, kind: "swapped", id: "3" })],
				}),
			),
			model((next) => {
				expect(bannerMain(next)).toBe("module 3 program live");
				expect(next.cursor).toBe(1);
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "module 3 program live",
					sub: "",
				}),
			),
		);
	});

	test("the arrival banner states the wave, the roll, and the restarts (D7)", () => {
		story(
			update,
			given({ ...initial, arrivalPending: true }),
			message(
				Message.GotGameChange({
					summary: summary({
						wave: 3,
						modifier: {
							event: { tag: "Surge" },
							spawnIntervalMult: 1.5,
							hpMult: 1,
							speedMult: 1,
							mixShift: [0, 0, 0],
							elites: false,
						},
						restarts: 2,
					}),
					events: [],
				}),
			),
			model((next) => {
				expect(next.arrivalPending).toBe(false);
				expect(bannerMain(next)).toBe("wave 3");
				expect(next.banner._tag === "Some" ? next.banner.value.sub : "").toBe(
					"surge — spawns ×1.5 slower · restarts 2",
				);
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "wave 3",
					sub: "surge — spawns ×1.5 slower · restarts 2",
				}),
			),
		);
	});

	test("the shield debut raises once per session (W10)", () => {
		story(
			update,
			given({ ...initial, hud: summary() }),
			message(
				Message.GotGameChange({
					summary: summary(),
					events: [
						event({ seq: 1, kind: "spawned", id: "7", enemyKind: "chaser" }),
						event({ seq: 2, kind: "spawned", id: "8", enemyKind: "shield" }),
					],
				}),
			),
			model((next) => {
				expect(bannerMain(next)).toBe("new archetype: shield");
				expect(next.banner._tag === "Some" ? next.banner.value.sub : "").toBe(
					"beams splash off it — shells bite",
				);
				expect(next.shieldSeen).toBe(true);
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "new archetype: shield",
					sub: "beams splash off it — shells bite",
				}),
			),
			message(
				Message.GotGameChange({
					summary: summary(),
					events: [
						event({ seq: 3, kind: "spawned", id: "9", enemyKind: "shield" }),
					],
				}),
			),
			model((next) => {
				expect(next.shieldSeen).toBe(true);
				expect(bannerMain(next)).toBe("");
			}),
			Command.expectNone(),
		);
	});

	test("a gone shield never debuts", () => {
		story(
			update,
			given({ ...initial, hud: summary() }),
			message(
				Message.GotGameChange({
					summary: summary(),
					events: [
						event({ seq: 1, kind: "gone", id: "8", enemyKind: "shield" }),
					],
				}),
			),
			model((next) => {
				expect(next.shieldSeen).toBe(false);
				expect(bannerMain(next)).toBe("");
			}),
			Command.expectNone(),
		);
	});

	test("the stale plate reads current health, not a counter (R9)", () => {
		story(
			update,
			given(init().model),
			message(
				Message.GotGameChange({
					summary: summary({ stale: true }),
					events: [],
				}),
			),
			model((next) => {
				expect(next.hud.stale).toBe(true);
			}),
			message(
				Message.GotGameChange({
					summary: summary({ stale: false }),
					events: [],
				}),
			),
			model((next) => {
				expect(next.hud.stale).toBe(false);
			}),
		);
	});

	test("the cursor skips events it already consumed", () => {
		const delivered = [event({ seq: 1, kind: "swapped", id: "3" })];
		story(
			update,
			given({ ...initial, hud: summary() }),
			message(Message.GotGameChange({ summary: summary(), events: delivered })),
			model((next) => {
				expect(next.cursor).toBe(1);
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "module 3 program live",
					sub: "",
				}),
			),
			message(Message.GotGameChange({ summary: summary(), events: delivered })),
			model((next) => {
				expect(next.cursor).toBe(1);
				expect(next.banner._tag).toBe("None");
			}),
			Command.expectNone(),
		);
	});
});

// ---- selection rules (W2, W11, carried exactly from app.ts:147-163) ----

describe("the selection rules", () => {
	test("an insert adopts the INCOMING module when none is held", () => {
		story(
			update,
			given({ ...initial, hud: summary({ roster: rosterOf([1]) }) }),
			message(
				Message.GotGameChange({
					summary: summary({ roster: rosterOf([1, 3]) }),
					events: [],
				}),
			),
			model((next) => {
				expect(selectedId(next)).toBe(3);
			}),
		);
	});

	test("a valid selection is sticky: a fresh module never steals it", () => {
		story(
			update,
			given({
				...initial,
				hud: summary({ roster: rosterOf([1, 2]) }),
				selectedModule: Option.some(2),
			}),
			message(
				Message.GotGameChange({
					summary: summary({ roster: rosterOf([1, 2, 9]) }),
					events: [],
				}),
			),
			model((next) => {
				expect(selectedId(next)).toBe(2);
			}),
		);
	});

	test("the removal of the selected module adopts the lowest live module", () => {
		story(
			update,
			given({
				...initial,
				hud: summary({ roster: rosterOf([1, 2, 3]) }),
				selectedModule: Option.some(2),
			}),
			message(
				Message.GotGameChange({
					summary: summary({ roster: rosterOf([1, 3]) }),
					events: [],
				}),
			),
			model((next) => {
				expect(selectedId(next)).toBe(1);
			}),
		);
	});

	test("the removal of another module never moves the selection", () => {
		story(
			update,
			given({
				...initial,
				hud: summary({ roster: rosterOf([1, 2, 3]) }),
				selectedModule: Option.some(3),
			}),
			message(
				Message.GotGameChange({
					summary: summary({ roster: rosterOf([1, 3]) }),
					events: [],
				}),
			),
			model((next) => {
				expect(selectedId(next)).toBe(3);
			}),
		);
	});

	test("a reset batch removing the selected module adopts the lowest live, not the incoming", () => {
		story(
			update,
			given({
				...initial,
				hud: summary({ roster: rosterOf([1, 5]) }),
				selectedModule: Option.some(5),
			}),
			message(
				Message.GotGameChange({
					summary: summary({ roster: rosterOf([1, 4]) }),
					events: [],
				}),
			),
			model((next) => {
				expect(selectedId(next)).toBe(1);
			}),
		);
	});

	test("a fall to null with no inserts adopts the lowest live module", () => {
		story(
			update,
			given({
				...initial,
				hud: summary({ roster: rosterOf([1, 3]) }),
				selectedModule: Option.some(1),
			}),
			message(
				Message.GotGameChange({
					summary: summary({ roster: rosterOf([3]) }),
					events: [],
				}),
			),
			model((next) => {
				expect(selectedId(next)).toBe(3);
			}),
		);
	});

	test("the selection drops when the roster empties", () => {
		story(
			update,
			given({ ...initial, selectedModule: Option.some(2) }),
			message(
				Message.GotGameChange({ summary: summary({ roster: [] }), events: [] }),
			),
			model((next) => {
				expect(next.selectedModule._tag).toBe("None");
			}),
		);
	});

	test("SelectedModule sets the selection", () => {
		story(
			update,
			given(init().model),
			message(Message.SelectedModule({ id: 5 })),
			model((next) => {
				expect(selectedId(next)).toBe(5);
			}),
		);
	});
});

// ---- process death (R4) ----

describe("a dead process", () => {
	test("the plate names every process that reported death", () => {
		story(
			update,
			given(init().model),
			message(Message.ProcessDied({ name: "arena" })),
			model((next) => {
				expect(next.deadProcesses).toEqual(["arena"]);
			}),
			message(Message.ProcessDied({ name: "editor" })),
			model((next) => {
				expect(next.deadProcesses).toEqual(["arena", "editor"]);
			}),
		);
	});
});

// ---- the push flow (W4, P6.4) ----

describe("the push flow", () => {
	test("an edit settles into PushProgram targeting the lowest live module", () => {
		let pushedModuleId = 0;
		story(
			update,
			given({ ...initial, hud: summary({ roster: rosterOf([4, 2]) }) }),
			message(Message.ProgramChanged({ programJson: '{"version":1}' })),
			model((next) => {
				expect(next.push._tag).toBe("Pushing");
			}),
			Command.resolve(
				SettlePush.Interrupt(() =>
					Message.CompletedCancelSettlePush({ programJson: '{"version":1}' }),
				),
				Message.CompletedCancelSettlePush({ programJson: '{"version":1}' }),
			),
			Command.resolve(
				SettlePush,
				Message.CompletedPushSettle({ programJson: '{"version":1}' }),
			),
			model((next) => {
				expect(next.push._tag).toBe("Pushing");
			}),
			(simulation: StorySimulation<Model, Message>) => {
				pushedModuleId = pendingPushTarget(simulation.commands);
				return simulation;
			},
			model(() => {
				expect(pushedModuleId).toBe(2);
			}),
			Command.resolve(PushProgram, Message.SucceededPushProgram()),
			Command.resolve(railStatus("pushed"), Message.CompletedEditorStatus()),
			model((next) => {
				expect(next.push._tag).toBe("Pushed");
			}),
		);
	});

	test("the settle targets the selected module when it still lives", () => {
		let pushedModuleId = 0;
		story(
			update,
			given({
				...initial,
				hud: summary({ roster: rosterOf([4, 2]) }),
				selectedModule: Option.some(4),
			}),
			message(Message.ProgramChanged({ programJson: "{}" })),
			Command.resolve(
				SettlePush.Interrupt(() =>
					Message.CompletedCancelSettlePush({ programJson: "{}" }),
				),
				Message.CompletedCancelSettlePush({ programJson: "{}" }),
			),
			Command.resolve(
				SettlePush,
				Message.CompletedPushSettle({ programJson: "{}" }),
			),
			(simulation: StorySimulation<Model, Message>) => {
				pushedModuleId = pendingPushTarget(simulation.commands);
				return simulation;
			},
			model(() => {
				expect(pushedModuleId).toBe(4);
			}),
			Command.resolve(PushProgram, Message.SucceededPushProgram()),
			Command.resolve(railStatus("pushed"), Message.CompletedEditorStatus()),
		);
	});

	test("an edit with no live module refuses E_NO_MODULE and runs nothing", () => {
		story(
			update,
			given(init().model),
			message(Message.ProgramChanged({ programJson: "{}" })),
			Command.resolve(
				SettlePush.Interrupt(() =>
					Message.CompletedCancelSettlePush({ programJson: "{}" }),
				),
				Message.CompletedCancelSettlePush({ programJson: "{}" }),
			),
			Command.resolve(
				SettlePush,
				Message.CompletedPushSettle({ programJson: "{}" }),
			),
			model((next) => {
				expect(next.push._tag).toBe("Refused");
				expect(
					next.push._tag === "Refused" ? next.push.refusals[0]?.code : "",
				).toBe("E_NO_MODULE");
			}),
			// The editor rail carries the refusal where the author edits (W4).
			Command.resolve(
				railStatus("issues", [
					{
						code: "E_NO_MODULE",
						text: "no module to program yet",
						validation: true,
					},
				]),
				Message.CompletedEditorStatus(),
			),
			Command.expectNone(),
		);
	});

	test("a push refusal surfaces with its codes, toasts, and holds the toast", () => {
		story(
			update,
			given({
				...initial,
				hud: summary({ roster: rosterOf([1]) }),
				push: PushState.Pushing(),
			}),
			message(Message.RefusedPushProgram({ refusals: [cycleRefusal] })),
			Command.resolve(
				railStatus("issues", [cycleRefusal]),
				Message.CompletedEditorStatus(),
			),
			model((next) => {
				expect(next.push._tag).toBe("Refused");
				expect(next.toast._tag).toBe("Some");
			}),
			Command.resolve(
				HoldToast,
				Message.CompletedToastHold({ refusals: [cycleRefusal] }),
			),
			model((next) => {
				expect(next.toast._tag).toBe("None");
				expect(next.push._tag).toBe("Refused");
			}),
		);
	});

	test("a push transport failure rides raw and toasts", () => {
		story(
			update,
			given({
				...initial,
				hud: summary({ roster: rosterOf([1]) }),
				push: PushState.Pushing(),
			}),
			message(Message.FailedPushProgram({ reason: "network unreachable" })),
			Command.resolve(
				railStatus("issues", [transportRefusal]),
				Message.CompletedEditorStatus(),
			),
			model((next) => {
				expect(next.push._tag).toBe("Failed");
				expect(next.push._tag === "Failed" ? next.push.reason : "").toBe(
					"network unreachable",
				);
				expect(next.toast._tag).toBe("Some");
			}),
			Command.resolve(
				HoldToast,
				Message.CompletedToastHold({ refusals: [transportRefusal] }),
			),
		);
	});

	test("a toast completion naming another toast never clears it", () => {
		story(
			update,
			given({ ...initial, hud: summary({ roster: rosterOf([1]) }) }),
			message(Message.RefusedPushProgram({ refusals: [cycleRefusal] })),
			Command.resolve(
				railStatus("issues", [cycleRefusal]),
				Message.CompletedEditorStatus(),
			),
			// The stale beat names the transport toast while the cycle toast
			// holds — the guard keeps the younger toast.
			Command.resolve(
				HoldToast({ refusals: [cycleRefusal] }),
				Message.CompletedToastHold({ refusals: [transportRefusal] }),
			),
			model((next) => {
				expect(next.toast._tag).toBe("Some");
				expect(
					next.toast._tag === "Some" ? next.toast.value[0]?.text : "",
				).toBe("the graph cycles");
			}),
			message(Message.RefusedPlaceModule({ refusals: [transportRefusal] })),
			Command.resolve(
				HoldToast({ refusals: [transportRefusal] }),
				Message.CompletedToastHold({ refusals: [transportRefusal] }),
			),
			model((next) => {
				expect(next.toast._tag).toBe("None");
			}),
		);
	});

	test("a banner completion naming another banner never clears it", () => {
		story(
			update,
			given({ ...initial, hud: summary() }),
			message(
				Message.GotGameChange({ summary: summary({ wave: 3 }), events: [] }),
			),
			// The stale beat names the wave-2 banner while wave 3 holds.
			Command.resolve(
				HoldBanner({ main: "wave 3", sub: "" }),
				Message.CompletedBannerHold({ main: "wave 2", sub: "" }),
			),
			model((next) => {
				expect(bannerMain(next)).toBe("wave 3");
			}),
			message(
				Message.GotGameChange({ summary: summary({ wave: 4 }), events: [] }),
			),
			Command.resolve(
				HoldBanner({ main: "wave 4", sub: "" }),
				Message.CompletedBannerHold({ main: "wave 4", sub: "" }),
			),
			model((next) => {
				expect(next.banner._tag).toBe("None");
			}),
		);
	});

	test("the loss flash hold clears the flash", () => {
		story(
			update,
			given({ ...initial, hud: summary(), lossFlash: true }),
			message(Message.CompletedLossFlashHold()),
			model((next) => {
				expect(next.lossFlash).toBe(false);
			}),
		);
	});

	// W4: place/remove/reset failures surface on the toast but never touch
	// the program's push state.
	test("a place refusal toasts without touching the push state", () => {
		story(
			update,
			given(init().model),
			message(Message.RefusedPlaceModule({ refusals: [transportRefusal] })),
			model((next) => {
				expect(next.push._tag).toBe("Idle");
				expect(next.toast._tag).toBe("Some");
			}),
			Command.resolve(
				HoldToast,
				Message.CompletedToastHold({ refusals: [transportRefusal] }),
			),
		);
	});

	test("a place success changes nothing", () => {
		story(
			update,
			given(init().model),
			message(Message.SucceededPlaceModule()),
			model((next) => {
				expect(next).toEqual(init().model);
			}),
			Command.expectNone(),
		);
	});

	test("a remove failure toasts raw", () => {
		story(
			update,
			given(init().model),
			message(Message.FailedRemoveModule({ reason: "network unreachable" })),
			model((next) => {
				expect(next.toast._tag).toBe("Some");
			}),
			Command.resolve(
				HoldToast,
				Message.CompletedToastHold({ refusals: [transportRefusal] }),
			),
		);
	});

	test("a reset refusal toasts with codes", () => {
		story(
			update,
			given(init().model),
			message(Message.RefusedResetWorld({ refusals: [cycleRefusal] })),
			model((next) => {
				expect(next.toast._tag).toBe("Some");
			}),
			Command.resolve(
				HoldToast,
				Message.CompletedToastHold({ refusals: [cycleRefusal] }),
			),
		);
	});
});

// ---- the seeded boot never flashes red without a reducer loss (retune 19) ----

describe("the loss flash against the seeded boot", () => {
	test("kills, leaks, and swaps raise no red; a restart alone does", () => {
		const hud = summary({
			wave: 9,
			restarts: 1,
			counters: { integrity: 56, resource: 240, kills: 1387, waveKills: 214 },
		});
		story(
			update,
			given(init().model),
			message(Message.Applied()),
			Command.resolve(HoldArrivalArm, Message.CompletedArrivalArmHold()),
			message(Message.GotGameChange({ summary: hud, events: [] })),
			// The dramas ride one burst: a spawned debut, a kill with
			// evidence, a leak (the tower takes 8), a hot swap. The red beat
			// is the RESTART's alone — a leak must not raise it.
			message(
				Message.GotGameChange({
					summary: hud,
					events: [
						event({ seq: 2, kind: "spawned", id: "9", enemyKind: "shield" }),
						event({
							seq: 3,
							kind: "gone",
							id: "201",
							enemyKind: "chaser",
							x: 300,
						}),
						event({
							seq: 4,
							kind: "gone",
							id: "202",
							enemyKind: "chaser",
							x: 70,
							integrityDelta: -8,
						}),
						event({ seq: 5, kind: "swapped", id: "1" }),
					],
				}),
			),
			// The dramas raise the arrival banner and the debut — resolved
			// and cleared, the red beat untouched.
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "new archetype: shield",
					sub: "beams splash off it — shells bite",
				}),
			),
			model((next) => {
				expect(next.lossFlash).toBe(false);
				expect(next.cursor).toBe(5);
			}),
			// The reducer loss: restarts climb, the red beat fires.
			message(
				Message.GotGameChange({
					summary: summary({
						wave: 9,
						restarts: 2,
						counters: {
							integrity: 56,
							resource: 240,
							kills: 1387,
							waveKills: 214,
						},
					}),
					events: [],
				}),
			),
			// The red beat is up — assert BEFORE its hold resolves.
			model((next) => {
				expect(next.lossFlash).toBe(true);
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "wave lost — the tower rebuilds",
					sub: "restarts: 2",
				}),
			),
			Command.resolve(HoldLossFlash, Message.CompletedLossFlashHold()),
			model((next) => {
				expect(next.lossFlash).toBe(false);
			}),
		);
	});
});

// ---- mode ----

describe("the mode", () => {
	test("spectate is the boot mode; the user can play and return", () => {
		story(
			update,
			given(init().model),
			model((next) => {
				expect(next.mode._tag).toBe("Spectate");
			}),
			message(Message.ClickedPlay()),
			Command.resolve(ArmPlacement, Message.CompletedPlacementArm()),
			model((next) => {
				expect(next.mode._tag).toBe("Play");
				// W12: play arms placement — the arena's guide ring gates the
				// next ring click.
				expect(next.placing).toBe(true);
			}),
			message(Message.ClickedSpectate()),
			Command.resolve(ClearPlacement, Message.CompletedPlacementClear()),
			model((next) => {
				expect(next.mode._tag).toBe("Spectate");
				expect(next.placing).toBe(false);
			}),
		);
	});

	test("a ring click while armed places at the click angle and disarms (P8.2, R7)", () => {
		const angle = Math.PI / 2;
		story(
			update,
			given(modifyFields(init().model, { placing: () => true })),
			message(Message.ClickedRing({ angle })),
			Command.resolve(ClearPlacement, Message.CompletedPlacementClear()),
			// The instance form matches the PlaceModule args: the click angle
			// on the place ring — the geometry assertion and the resolve.
			Command.resolve(
				PlaceModule({
					x: Math.cos(angle) * ARENA.placeRing,
					y: Math.sin(angle) * ARENA.placeRing,
				}),
				Message.SucceededPlaceModule(),
			),
			model((next) => {
				expect(next.placing).toBe(false);
			}),
		);
	});
});
