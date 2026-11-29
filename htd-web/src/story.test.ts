// The shell's story suite: the connection truth, the change feed's model
// writes, the selection rules, the navigation and the timer beats. The
// shell is a spectator: its one mutation is the pregame start.

import { execSync } from "node:child_process";
import { join } from "node:path";
import { Option } from "effect";
import { Command, given, message, model, story } from "foldkit/story";
import { describe, expect, test } from "vitest";
import {
	ApplyMute,
	HoldBanner,
	init,
	ResolveEnemy,
	SendStart,
	update,
} from "./main";
import type { HudSummaryRow, Selection } from "./message";
import { Message } from "./message";

const initial = init().model;

const rosterEntry = (
	id: number,
	program: "live" | "staged" | "idle" = "live",
): HudSummaryRow["roster"][number] => ({
	id,
	x: 0,
	y: 0,
	owner: 1,
	restarting: false,
	program,
	kills: 0,
	damage: 0,
	label: "",
	draw: 0,
	loadedTick: 0,
	summary: "",
});

const player = (
	id: number,
	name: string,
): HudSummaryRow["players"][number] => ({
	id,
	name,
	colour: "#40d0b0",
	credits: 30,
	energyCap: 30,
	energyUsed: 0,
	towerCap: 6,
	energyTier: 0,
	towerTier: 0,
});

function summary(overrides: Partial<HudSummaryRow> = {}): HudSummaryRow {
	return {
		wave: 1,
		tick: 10,
		phase: "Running",
		boss: false,
		roster: [],
		players: [player(1, "ada")],
		counters: { health: 100, kills: 0, deaths: 0, waveKills: 0 },
		stale: false,
		restarts: 0,
		elapsedTicks: 10,
		runOrdinal: 1,
		...overrides,
	};
}

const bannerMain = (next: typeof initial): string =>
	next.banner._tag === "Some" ? next.banner.value.main : "";

const selectionOf = (next: typeof initial): Selection | null =>
	next.selection._tag === "Some" ? next.selection.value : null;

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

	test("applied lifts the veil — the watch resumes", () => {
		story(
			update,
			given({ ...initial, veil: true }),
			message(Message.Applied()),
			model((next) => {
				expect(next.veil).toBe(false);
			}),
		);
	});
});

describe("the change feed", () => {
	test("a wave change announces itself", () => {
		const running = { ...initial, synced: true, hud: summary({ wave: 1 }) };
		story(
			update,
			given(running),
			message(
				Message.GotGameChange({
					summary: summary({ wave: 2, tick: 400 }),
					events: [],
				}),
			),
			model((next) => {
				expect(next.hud.wave).toBe(2);
				expect(bannerMain(next)).toBe("wave 2");
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "wave 2",
					sub: "",
					subColour: null,
				}),
			),
		);
	});

	test("a restart announces the rebuild", () => {
		const running = {
			...initial,
			synced: true,
			hud: summary({ restarts: 1, wave: 3 }),
		};
		story(
			update,
			given(running),
			message(
				Message.GotGameChange({
					summary: summary({ wave: 3, restarts: 2 }),
					events: [],
				}),
			),
			model((next) => {
				expect(bannerMain(next)).toBe("wave lost — the core rebuilds");
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "wave lost — the core rebuilds",
					sub: "restarts: 2",
					subColour: null,
				}),
			),
		);
	});

	test("a burst queues its banners — no fold drops (R46)", () => {
		// Wave 2 and tower 1's swap land in one change: the head shows, the
		// swap waits its hold, and the completion advances the queue. The
		// owner read joins through the HOLDING hud's roster (the change's
		// summary lands after the banner computation).
		const running = {
			...initial,
			synced: true,
			hud: summary({ wave: 1, roster: [rosterEntry(1)] }),
		};
		story(
			update,
			given(running),
			message(
				Message.GotGameChange({
					summary: summary({
						wave: 2,
						tick: 400,
						roster: [rosterEntry(1)],
					}),
					events: [
						{
							seq: 3,
							kind: "swapped",
							id: "1",
							enemyKind: "",
							x: 0,
							y: 0,
							tick: 400,
							at: 400,
							healthDelta: 0,
						},
					],
				}),
			),
			model((next) => {
				expect(bannerMain(next)).toBe("wave 2");
				expect(next.bannerQueue).toHaveLength(1);
				expect(next.bannerQueue[0]?.main).toBe("tower 1 program live");
				// The tower event's sub-line pins its owner (name + hue).
				expect(next.bannerQueue[0]?.sub).toBe("ada");
				expect(next.bannerQueue[0]?.subColour).toBe("#40d0b0");
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "wave 2",
					sub: "",
					subColour: null,
				}),
			),
			model((next) => {
				expect(bannerMain(next)).toBe("tower 1 program live");
				expect(next.bannerQueue).toHaveLength(0);
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "tower 1 program live",
					sub: "ada",
					subColour: "#40d0b0",
				}),
			),
			model((next) => {
				expect(next.banner._tag).toBe("None");
			}),
		);
	});

	test("three banners in one burst all play, in order (R49)", () => {
		// One change carries the wave flip, the core's rebuild and the
		// swap: the head shows now, the rest hold their own spans, and
		// every completion arms the next — the queue never drops a fold
		// and never leaves a banner without its hold.
		const running = {
			...initial,
			synced: true,
			hud: summary({ wave: 1, restarts: 1, roster: [rosterEntry(1)] }),
		};
		const swap = {
			seq: 3,
			kind: "swapped",
			id: "1",
			enemyKind: "",
			x: 0,
			y: 0,
			tick: 400,
			at: 400,
			healthDelta: 0,
		} as const;
		story(
			update,
			given(running),
			message(
				Message.GotGameChange({
					summary: summary({
						wave: 2,
						restarts: 2,
						tick: 400,
						roster: [rosterEntry(1)],
					}),
					events: [swap],
				}),
			),
			model((next) => {
				expect(bannerMain(next)).toBe("wave 2");
				expect(next.bannerQueue.map((b) => b.main)).toEqual([
					"wave lost — the core rebuilds",
					"tower 1 program live",
				]);
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "wave 2",
					sub: "",
					subColour: null,
				}),
			),
			model((next) => {
				expect(bannerMain(next)).toBe("wave lost — the core rebuilds");
				expect(next.bannerQueue.map((b) => b.main)).toEqual([
					"tower 1 program live",
				]);
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "wave lost — the core rebuilds",
					sub: "restarts: 2",
					subColour: null,
				}),
			),
			model((next) => {
				expect(bannerMain(next)).toBe("tower 1 program live");
				expect(next.bannerQueue).toHaveLength(0);
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "tower 1 program live",
					sub: "ada",
					subColour: "#40d0b0",
				}),
			),
			model((next) => {
				expect(next.banner._tag).toBe("None");
			}),
		);
	});

	test("the archetype keeps its name and drops its printed reason (R49)", () => {
		const running = { ...initial, synced: true, hud: summary({ wave: 3 }) };
		story(
			update,
			given(running),
			message(
				Message.GotGameChange({
					summary: summary({ wave: 3, tick: 500 }),
					events: [
						{
							seq: 4,
							kind: "spawned",
							id: "9",
							enemyKind: "shield",
							x: 0,
							y: 0,
							tick: 500,
							at: 500,
							healthDelta: 0,
						},
					],
				}),
			),
			model((next) => {
				expect(bannerMain(next)).toBe("new archetype: shield");
				expect(next.banner._tag === "Some" ? next.banner.value.sub : "").toBe(
					"",
				);
			}),
			Command.resolve(
				HoldBanner,
				Message.CompletedBannerHold({
					main: "new archetype: shield",
					sub: "",
					subColour: null,
				}),
			),
		);
	});

	test("the replay lays the baseline and announces nothing (F2)", () => {
		// A mid-run join's first change carries the whole history — the
		// banner never re-announces rows it did not witness.
		story(
			update,
			given(initial),
			message(
				Message.GotGameChange({
					summary: summary({ wave: 7, restarts: 2 }),
					events: [
						{
							seq: 12,
							kind: "swapped",
							id: "2",
							enemyKind: "",
							x: 0,
							y: 0,
							tick: 900,
							at: 0,
							healthDelta: 0,
						},
					],
				}),
			),
			model((next) => {
				expect(next.synced).toBe(true);
				expect(next.banner._tag).toBe("None");
			}),
		);
	});

	test("pregame announces nothing (F2)", () => {
		story(
			update,
			given({ ...initial, synced: true, hud: summary({ phase: "Pregame" }) }),
			message(
				Message.GotGameChange({
					summary: summary({ phase: "Pregame", wave: 1 }),
					events: [
						{
							seq: 3,
							kind: "swapped",
							id: "1",
							enemyKind: "",
							x: 0,
							y: 0,
							tick: 0,
							at: 0,
							healthDelta: 0,
						},
					],
				}),
			),
			model((next) => {
				expect(next.banner._tag).toBe("None");
			}),
		);
	});

	test("the feed merges by id and keeps the cap", () => {
		const seeded = {
			...initial,
			feed: [
				{
					id: 1,
					tick: 5,
					kind: "leak",
					actor: 0,
					text: "1 leaked",
					details: "",
				},
			],
			feedCursor: 1,
		};
		story(
			update,
			given(seeded),
			message(
				Message.GotGameChange({
					summary: summary(),
					events: [],
					feed: [
						{
							id: 2,
							tick: 6,
							kind: "agent",
							actor: 1,
							text: "holding the rim",
							details: "",
						},
					],
				}),
			),
			model((next) => {
				expect(next.feed).toHaveLength(2);
				expect(next.feed[1]?.actor).toBe(1);
				expect(next.feedCursor).toBe(2);
			}),
		);
	});

	test("a fold re-ship merges the row in place", () => {
		const seeded = {
			...initial,
			feed: [
				{
					id: 1,
					tick: 5,
					kind: "leak",
					actor: 0,
					text: "1 leaked",
					details: "",
				},
			],
			feedCursor: 1,
		};
		story(
			update,
			given(seeded),
			message(
				Message.GotGameChange({
					summary: summary(),
					events: [],
					feed: [
						{
							id: 1,
							tick: 5,
							kind: "leak",
							actor: 0,
							text: "1 leaked · 2 leaked",
							details: "",
						},
					],
				}),
			),
			model((next) => {
				expect(next.feed).toHaveLength(1);
				expect(next.feed[0]?.text).toBe("1 leaked · 2 leaked");
			}),
		);
	});
});

describe("the selection (027 R7)", () => {
	test("a tower selection survives while the row lives", () => {
		const started = {
			...initial,
			selection: Option.some({ tag: "tower" as const, id: 7 }),
			hud: summary({ roster: [rosterEntry(7)] }),
		};
		story(
			update,
			given(started),
			message(
				Message.GotGameChange({
					summary: summary({ roster: [rosterEntry(7)] }),
					events: [],
				}),
			),
			model((next) => {
				expect(selectionOf(next)).toEqual({ tag: "tower", id: 7 });
			}),
		);
	});

	test("a tower selection clears when the row dies", () => {
		const started = {
			...initial,
			selection: Option.some({ tag: "tower" as const, id: 7 }),
			hud: summary({ roster: [rosterEntry(7)] }),
		};
		story(
			update,
			given(started),
			message(Message.GotGameChange({ summary: summary(), events: [] })),
			model((next) => {
				expect(selectionOf(next)).toBeNull();
			}),
		);
	});

	test("an enemy selection clears when its read answers gone", () => {
		const started = {
			...initial,
			selection: Option.some({ tag: "enemy" as const, id: "12" }),
			enemyRead: {
				kind: "chaser",
				hp: 3,
				maxHp: 3,
				boss: null,
				spawnWave: 1,
			},
		};
		story(
			update,
			given(started),
			message(
				Message.GotGameChange({
					summary: summary(),
					events: [],
					selected: null,
				}),
			),
			model((next) => {
				expect(selectionOf(next)).toBeNull();
				expect(next.enemyRead).toBeNull();
			}),
		);
	});

	test("an enemy selection refreshes its read from the change", () => {
		const started = {
			...initial,
			selection: Option.some({ tag: "enemy" as const, id: "12" }),
		};
		story(
			update,
			given(started),
			message(
				Message.GotGameChange({
					summary: summary(),
					events: [],
					selected: {
						kind: "chaser",
						hp: 1,
						maxHp: 3,
						boss: 0,
						spawnWave: 10,
					},
				}),
			),
			model((next) => {
				expect(next.enemyRead).toEqual({
					kind: "chaser",
					hp: 1,
					maxHp: 3,
					boss: 0,
					spawnWave: 10,
				});
			}),
		);
	});

	test("SelectedEnemy opens the read resolution", () => {
		story(
			update,
			given(initial),
			message(Message.SelectedEnemy({ id: "12" })),
			model((next) => {
				expect(selectionOf(next)).toEqual({ tag: "enemy", id: "12" });
			}),
			Command.expectExact(ResolveEnemy),
			Command.resolve(ResolveEnemy, Message.EnemyResolved({ read: null })),
		);
	});
});

describe("the sound switch", () => {
	test("the page starts muted, and the applied record opens the voice", () => {
		story(
			update,
			given(initial),
			message(Message.MuteToggled()),
			model((next) => {
				// The press asks; the model waits for what the player did.
				expect(next.muted).toBe(true);
			}),
			Command.expectExact(ApplyMute),
			Command.resolve(ApplyMute, Message.MuteApplied({ muted: false })),
			model((next) => {
				expect(next.muted).toBe(false);
			}),
		);
	});

	test("the press asks for the other state", () => {
		story(
			update,
			given({ ...initial, muted: false }),
			message(Message.MuteToggled()),
			Command.expectExact(ApplyMute),
			Command.resolve(ApplyMute, Message.MuteApplied({ muted: true })),
			model((next) => {
				expect(next.muted).toBe(true);
			}),
		);
	});
});

describe("the navigation and the rail", () => {
	test("Navigated moves the screen", () => {
		story(
			update,
			given(initial),
			message(Message.Navigated({ screen: "modules" })),
			model((next) => {
				expect(next.screen).toBe("modules");
			}),
		);
	});

	test("UpgradePlayerSelected pins the selector", () => {
		story(
			update,
			given(initial),
			message(Message.UpgradePlayerSelected({ id: 2 })),
			model((next) => {
				expect(next.upgradePlayer._tag).toBe("Some");
			}),
		);
	});
});

describe("the start (027 D5)", () => {
	test("start-button-calls-start-once: the request opens exactly one SendStart", () => {
		story(
			update,
			given(initial),
			message(Message.StartRequested()),
			model((next) => {
				// The model waits for the world row: the phase flips there.
				expect(next.hud.phase).toBe("Pregame");
			}),
			Command.expectExact(SendStart),
			Command.resolve(SendStart, Message.StartSent()),
		);
	});

	test("start-button-calls-start-once: the tree carries exactly one reducer call", () => {
		// The browser's ONLY mutation (027 D5): exactly one `.reducers.`
		// call site lives under src — SendStart's. The scan is the guard.
		const root = join(import.meta.dirname, "..");
		const files = execSync(`grep -rl "\\.reducers\\." src --include='*.ts'`, {
			cwd: root,
			encoding: "utf8",
		})
			.trim()
			.split("\n")
			.filter((line) => line.length > 0 && !line.includes(".test.ts"));
		expect(files).toEqual(["src/main.ts"]);
		const calls = execSync(`grep -c "reducers\\.start(" src/main.ts`, {
			cwd: root,
			encoding: "utf8",
		}).trim();
		expect(calls).toBe("1");
	});

	test("StartSent leaves the model alone", () => {
		story(
			update,
			given(initial),
			message(Message.StartSent()),
			model((next) => {
				expect(next).toEqual(initial);
			}),
			Command.expectNone(),
		);
	});
});
