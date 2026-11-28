// The shell's story suite: the connection truth, the change feed's model
// writes, the reading navigation, and the timer beats. No edit command
// exists; the shell is a read-only spectator.

import { Option } from "effect";
import { Command, given, message, model, story } from "foldkit/story";
import { describe, expect, test } from "vitest";
import {
	HoldArrivalArm,
	HoldBanner,
	HoldLossFlash,
	init,
	update,
} from "./main";
import type { HudSummaryRow } from "./message";
import { Message } from "./message";

const initial = init().model;

const rosterEntry = (
	id: number,
	program: "live" | "staged" | "idle" = "live",
): HudSummaryRow["roster"][number] => ({
	id,
	x: 0,
	y: 0,
	targetMode: "nearest",
	restarting: false,
	program,
	refused: false,
	draw: 4,
	pendingDraw: 0,
	bytes: 120,
	frameTicks: 10,
	currentNode: "n2",
	frameWeapon: "beam",
	frameMode: "nearest",
});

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
		elapsedTicks: 10,
		runOrdinal: 1,
		budget: 12,
		slots: 2,
		slotReady: [0, 0],
		ownedTechs: [],
		energy: { live: 0, reserved: 0, cap: 20 },
		...overrides,
	};
}

const bannerMain = (next: typeof initial): string =>
	next.banner._tag === "Some" ? next.banner.value.main : "";

const selectedId = (next: typeof initial): number | null =>
	next.selectedModule._tag === "Some" ? next.selectedModule.value : null;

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

	test("a drop is transport-stale under the veil", () => {
		story(
			update,
			given(initial),
			message(Message.Disconnected({ reason: "socket closed" })),
			model((next) => {
				expect(next.status._tag).toBe("TransportStale");
				expect(next.veil).toBe(true);
			}),
		);
	});

	test("cannot-reach lifts the veil — the copy would lie", () => {
		story(
			update,
			given(initial),
			message(Message.CannotReach({ reason: "refused" })),
			model((next) => {
				expect(next.status._tag).toBe("CannotReach");
				expect(next.veil).toBe(false);
			}),
		);
	});

	test("applied lifts the veil and arms the arrival beat", () => {
		story(
			update,
			given({ ...initial, veil: true }),
			message(Message.Applied()),
			model((next) => {
				expect(next.veil).toBe(false);
				expect(next.arrivalPending).toBe(true);
			}),
			Command.resolve(HoldArrivalArm, Message.CompletedArrivalArmHold()),
		);
	});
});

describe("the change feed", () => {
	test("lands the summary and selects the lowest live module", () => {
		story(
			update,
			given(initial),
			message(
				Message.GotGameChange({
					summary: summary({ roster: [rosterEntry(2), rosterEntry(1)] }),
					events: [],
				}),
			),
			model((next) => {
				expect(next.hud.roster).toHaveLength(2);
				expect(selectedId(next)).toBe(1);
			}),
		);
	});

	test("appends journal rows and splits past the cursor", () => {
		const row = {
			id: 3,
			tick: 12,
			kind: "leak",
			text: "1 leaked · −5 integrity",
		};
		const split = {
			id: 4,
			run: 1,
			wave: 1,
			clearTick: 12,
			restarts: 0,
		};
		story(
			update,
			given(initial),
			message(
				Message.GotGameChange({
					summary: summary(),
					events: [],
					journal: [row],
					splits: [split],
				}),
			),
			model((next) => {
				expect(next.journal).toEqual([row]);
				expect(next.splits).toEqual([split]);
				expect(next.journalCursor).toBe(3);
				expect(next.splitCursor).toBe(4);
			}),
		);
	});

	test("a same-tick fold replaces the row by id", () => {
		const row = {
			id: 3,
			tick: 12,
			kind: "leak",
			text: "1 leaked · −3 integrity",
		};
		story(
			update,
			given({ ...initial, journal: [row], journalCursor: 3 }),
			message(
				Message.GotGameChange({
					summary: summary(),
					events: [],
					journal: [{ ...row, text: "2 leaked · −6 integrity" }],
				}),
			),
			model((next) => {
				expect(next.journal).toHaveLength(1);
				expect(next.journal[0]?.text).toBe("2 leaked · −6 integrity");
			}),
		);
	});

	test("a wave change raises the wave banner", () => {
		story(
			update,
			given({ ...initial, hud: summary({ wave: 1, tick: 10 }) }),
			message(
				Message.GotGameChange({
					summary: summary({ wave: 2, tick: 20 }),
					events: [],
				}),
			),
			model((next) => {
				expect(bannerMain(next)).toBe("wave 2");
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({ main: "wave 2", sub: "" }),
			),
		);
	});

	test("a restart raises the lost banner and the loss flash", () => {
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
				expect(bannerMain(next)).toBe("wave lost — the tower rebuilds");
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
		);
	});

	test("the first shield debut is once per session", () => {
		const event = {
			seq: 1,
			kind: "spawned",
			id: "1",
			enemyKind: "shield",
			x: 0,
			y: 0,
			tick: 10,
			at: 500,
			integrityDelta: 0,
		};
		story(
			update,
			given(initial),
			message(
				Message.GotGameChange({
					summary: summary(),
					events: [event],
				}),
			),
			model((next) => {
				expect(next.shieldSeen).toBe(true);
				expect(bannerMain(next)).toBe("new archetype: shield");
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "new archetype: shield",
					sub: "beams splash off it — shells bite",
				}),
			),
		);
	});
});

describe("the reading navigation", () => {
	test("Navigated opens a screen and keeps the board selection", () => {
		story(
			update,
			given({ ...initial, selectedModule: Option.some(2) }),
			message(Message.Navigated({ screen: "journal" })),
			model((next) => {
				expect(next.screen).toBe("journal");
				expect(selectedId(next)).toBe(2);
			}),
		);
	});

	test("SelectedModule opens the inspector", () => {
		story(
			update,
			given(initial),
			message(Message.SelectedModule({ id: 3 })),
			model((next) => {
				expect(next.screen).toBe("inspector");
				expect(selectedId(next)).toBe(3);
			}),
		);
	});

	test("a removed selection adopts the lowest live module", () => {
		story(
			update,
			given({
				...initial,
				selectedModule: Option.some(2),
				hud: summary({ roster: [rosterEntry(1), rosterEntry(2)] }),
			}),
			message(
				Message.GotGameChange({
					summary: summary({ roster: [rosterEntry(1)] }),
					events: [],
				}),
			),
			model((next) => {
				expect(selectedId(next)).toBe(1);
			}),
		);
	});

	test("a removal wins over an insert in the same batch", () => {
		story(
			update,
			given({
				...initial,
				selectedModule: Option.some(2),
				hud: summary({ roster: [rosterEntry(1), rosterEntry(2)] }),
			}),
			message(
				Message.GotGameChange({
					summary: summary({ roster: [rosterEntry(1), rosterEntry(3)] }),
					events: [],
				}),
			),
			model((next) => {
				expect(selectedId(next)).toBe(1);
			}),
		);
	});

	test("an empty roster drops the selection", () => {
		story(
			update,
			given({
				...initial,
				selectedModule: Option.some(2),
				hud: summary({ roster: [rosterEntry(2)] }),
			}),
			message(
				Message.GotGameChange({
					summary: summary({ roster: [] }),
					events: [],
				}),
			),
			model((next) => {
				expect(selectedId(next)).toBeNull();
			}),
		);
	});

	test("the inspector adopts the lowest module when none is held", () => {
		story(
			update,
			given({
				...initial,
				hud: summary({ roster: [rosterEntry(2), rosterEntry(1)] }),
			}),
			message(Message.Navigated({ screen: "inspector" })),
			model((next) => {
				expect(next.screen).toBe("inspector");
				expect(selectedId(next)).toBe(1);
			}),
		);
	});
});

describe("the timer beats", () => {
	test("a banner hold clears only the banner it timed", () => {
		story(
			update,
			given({
				...initial,
				banner: Option.some({ main: "wave 2", sub: "" }),
			}),
			message(Message.CompletedBannerHold({ main: "wave 2", sub: "" })),
			model((next) => {
				expect(next.banner._tag).toBe("None");
			}),
		);
	});

	test("a stale banner hold leaves a younger banner", () => {
		story(
			update,
			given({
				...initial,
				banner: Option.some({ main: "wave 3", sub: "" }),
			}),
			message(Message.CompletedBannerHold({ main: "wave 2", sub: "" })),
			model((next) => {
				expect(bannerMain(next)).toBe("wave 3");
			}),
		);
	});

	test("the loss flash hold clears the flash", () => {
		story(
			update,
			given({ ...initial, lossFlash: true }),
			message(Message.CompletedLossFlashHold()),
			model((next) => {
				expect(next.lossFlash).toBe(false);
			}),
		);
	});
});
