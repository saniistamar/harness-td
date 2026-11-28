// The shell: model, update, view. The browser is a read-only spectator:
// the model carries the connection, the HUD summary, the feed and splits,
// and the reading screen. There is no editor, push, placement or world
// control. The game world arrives as one GotGameChange message per
// qualifying transaction; the change subscriptions own the reads.

import {
	Array as Arr,
	Duration,
	Effect,
	Filter,
	Option,
	Order,
	Result,
	Schema,
	Stream,
} from "effect";
import { Command, type Runtime, Subscription, type Update } from "foldkit";
import type { Document, HtmlBuilder } from "foldkit/html";
import { defineTaggedUnion } from "foldkit/schema";
import { modifyFields } from "foldkit/struct";
import { getLastWorldAtMs } from "./game/db/store";
import { modifierLine } from "./game/grammar";
import {
	type GameEventRow,
	HudSummaryRow,
	FeedEntryRow,
	Message,
	Screen,
	type HudSummaryRow as Summary,
	WaveSplitRow,
} from "./message";
import {
	connectionSubscriptions,
	type GameConnectionService,
} from "./shell/connection";
import { GameDb } from "./shell/db";
import { changeSubscriptions } from "./shell/changes";
import { MOTION, SHELL } from "./tokens";
import { inspectorScreenView } from "./views/inspector-screen";
import { feedScreenView } from "./views/feed-screen";
import { railView } from "./views/rail";
import { stageView } from "./views/stage";
import { stripView } from "./views/strip";
import { treeScreenView } from "./views/tree-screen";

// MODEL

/** The connection status: a transport-stale drop waits on the SDK's
 *  automatic reconnect; cannot-reach means the first connection failed and
 *  the SDK will not retry — reload is the remedy. */
export const ConnectionStatus = defineTaggedUnion({
	Connecting: {},
	Connected: { identity: Schema.String },
	TransportStale: { reason: Schema.String },
	CannotReach: { reason: Schema.String },
});
export type ConnectionStatus = typeof ConnectionStatus.Type;

const BannerRow = Schema.Struct({ main: Schema.String, sub: Schema.String });

export const Model = Schema.Struct({
	status: ConnectionStatus,
	/** The reading screen: board, inspector, full feed, full tree. */
	screen: Screen,
	selectedTower: Schema.Option(Schema.Number),
	/** The rail's transient program preview. Hover/focus may name a tower
	 *  without taking the selection or leaving the board; the strip falls
	 *  back to the selected tower, then the lowest live id. */
	previewTower: Schema.Option(Schema.Number),
	selectedTreeNode: Schema.Option(Schema.String),
	banner: Schema.Option(BannerRow),
	veil: Schema.Boolean,
	/** The applied batch's arrival is waiting for its summary. */
	arrivalPending: Schema.Boolean,
	lossFlash: Schema.Boolean,
	hud: HudSummaryRow,
	cursor: Schema.Number,
	/** The dead-process plate names every process that reported death — a
	 *  second death cannot hide the first. */
	deadProcesses: Schema.Array(Schema.String),
	/** The archetype debut is once per session — the gate lives here. */
	shieldSeen: Schema.Boolean,
	/** The feed and the splits, appended cursor-incrementally. */
	feed: Schema.Array(FeedEntryRow),
	feedCursor: Schema.Number,
	splits: Schema.Array(WaveSplitRow),
	splitCursor: Schema.Number,
});
export type Model = typeof Model.Type;

const emptySummary: Summary = {
	wave: 0,
	tick: 0,
	modifier: null,
	roster: [],
	counters: { health: 0, resource: 0, kills: 0, waveKills: 0 },
	highest: 0,
	incomePerMin: null,
	degraded: false,
	stale: false,
	restarts: 0,
	elapsedTicks: 0,
	runOrdinal: 0,
	budget: null,
	slots: null,
	slotReady: [],
	ownedTechs: [],
	energy: { live: 0, reserved: 0, cap: 0 },
};

// INIT

export const init: Runtime.ApplicationInit<Model, Message> = () => ({
	model: {
		status: ConnectionStatus.Connecting(),
		screen: "board",
		selectedTower: Option.none(),
		previewTower: Option.none(),
		selectedTreeNode: Option.none(),
		banner: Option.none(),
		veil: false,
		arrivalPending: false,
		lossFlash: false,
		hud: emptySummary,
		cursor: 0,
		deadProcesses: [],
		shieldSeen: false,
		feed: [],
		feedCursor: 0,
		splits: [],
		splitCursor: 0,
	},
});

// TIMER COMMANDS

export const HoldBanner = Command.define("HoldBanner", {
	args: { main: Schema.String, sub: Schema.String },
	messages: [Message.CompletedBannerHold],
	execute: ({ main, sub }) =>
		Effect.sleep(Duration.millis(SHELL.bannerMs)).pipe(
			Effect.as(Message.CompletedBannerHold({ main, sub })),
		),
});

export const HoldLossFlash = Command.define("HoldLossFlash", {
	messages: [Message.CompletedLossFlashHold],
	execute: Effect.sleep(Duration.millis(SHELL.lossFlashMs)).pipe(
		Effect.as(Message.CompletedLossFlashHold()),
	),
});

/** The arrival arm outlives an applied batch by one beat: a replay over a
 *  frozen world fires applied with zero changed rows — no GotGameChange
 *  arrives to consume the arm, and this hold clears it instead. */
export const HoldArrivalArm = Command.define("HoldArrivalArm", {
	messages: [Message.CompletedArrivalArmHold],
	execute: Effect.sleep(Duration.millis(SHELL.arrivalArmMs)).pipe(
		Effect.as(Message.CompletedArrivalArmHold()),
	),
});

// UPDATE

type UpdateReturn = Update.Return<Model, Message, GameConnectionService>;

const rosterIds = (summary: Summary): Array<number> =>
	Arr.map(summary.roster, (tower) => tower.id);

/** A valid selection is sticky: it survives every transaction untouched.
 *  An insert adopts the incoming tower only when the held selection is null
 *  or no longer live; a removal adopts the lowest live tower. */
const keepSelected = (before: Model, after: Summary): Option.Option<number> => {
	const afterIds = rosterIds(after);
	const held = before.selectedTower;
	if (Option.isSome(held) && Arr.contains(afterIds, held.value)) {
		return held;
	}
	const beforeIds = rosterIds(before.hud);
	const inserted = Arr.filter(afterIds, (id) => !Arr.contains(beforeIds, id));
	if (Option.isSome(held)) {
		return Arr.head(Arr.sort(afterIds, Order.Number));
	}
	if (Arr.isReadonlyArrayNonEmpty(inserted)) {
		return Arr.head(Arr.sort(inserted, Order.Number));
	}
	return Arr.head(Arr.sort(afterIds, Order.Number));
};

const selectedOrFirst = (model: Model): Option.Option<number> =>
	Option.isSome(model.selectedTower)
		? model.selectedTower
		: Arr.head(Arr.sort(rosterIds(model.hud), Order.Number));

const gotGameChange = (
	model: Model,
	summary: Summary,
	events: ReadonlyArray<GameEventRow>,
	feed: ReadonlyArray<FeedEntryRow> = [],
	splits: ReadonlyArray<WaveSplitRow> = [],
): UpdateReturn => {
	const fresh = Arr.filter(events, (event) => event.seq > model.cursor);

	let banner = model.banner;
	let flash = false;
	if (model.hud.wave !== 0 && summary.wave !== model.hud.wave) {
		banner = Option.some({ main: `wave ${summary.wave}`, sub: "" });
	}
	if (model.hud.restarts !== 0 && summary.restarts > model.hud.restarts) {
		banner = Option.some({
			main: "wave lost — the core rebuilds",
			sub: `restarts: ${summary.restarts}`,
		});
		flash = true;
	}
	const swap = Arr.findLast(fresh, (event) => event.kind === "swapped");
	if (Option.isSome(swap)) {
		banner = Option.some({
			main: `tower ${swap.value.id} program live`,
			sub: "",
		});
	}
	const debut = Arr.findFirst(
		fresh,
		(event) => event.kind === "spawned" && event.enemyKind === "shield",
	);
	let shieldSeen = model.shieldSeen;
	if (Option.isSome(debut) && !shieldSeen) {
		shieldSeen = true;
		banner = Option.some({
			main: "new archetype: shield",
			sub: "beams splash off it — shells bite",
		});
	}
	if (model.arrivalPending) {
		const line = modifierLine(summary.modifier);
		banner = Option.some({
			main: `wave ${summary.wave}`,
			sub: `${line ?? "steady"} · restarts ${summary.restarts}`,
		});
	}

	// A same-tick fold updates the row in place; merge by id so the folded
	// text replaces the earlier row and the feed's re-ship never duplicates.
	const feedById = new Map(model.feed.map((row) => [row.id, row]));
	for (const row of feed) feedById.set(row.id, row);
	const appendedFeed =
		feedById.size === model.feed.length && feed.length === 0
			? model.feed
			: [...feedById.values()].sort((a, b) => a.id - b.id).slice(-256);
	const freshSplits = Arr.filter(
		splits,
		(split) => !Arr.contains(model.splits, split),
	);
	const appendedSplits =
		freshSplits.length > 0 ? [...model.splits, ...freshSplits] : model.splits;

	return {
		model: modifyFields(model, {
			hud: () => summary,
			banner: () => banner,
			lossFlash: (was) => was || flash,
			shieldSeen: () => shieldSeen,
			arrivalPending: () => false,
			selectedTower: () => keepSelected(model, summary),
			previewTower: () => {
				const previewId = Option.getOrUndefined(model.previewTower);
				return previewId !== undefined &&
					Arr.some(summary.roster, (m) => m.id === previewId)
					? Option.some(previewId)
					: Option.none();
			},
			cursor: (cursor) => {
				const last = Arr.last(fresh);
				return Option.isSome(last) ? last.value.seq : cursor;
			},
			feed: () => appendedFeed,
			feedCursor: () => {
				const last = Arr.last(feed);
				return Option.isSome(last) ? last.value.id : model.feedCursor;
			},
			splits: () => appendedSplits,
			splitCursor: () => {
				const last = Arr.last(splits);
				return Option.isSome(last) ? last.value.id : model.splitCursor;
			},
		}),
		commands: [
			...(flash ? [HoldLossFlash()] : []),
			...(Option.isSome(banner)
				? [HoldBanner({ main: banner.value.main, sub: banner.value.sub })]
				: []),
		],
	};
};

export const update = (model: Model, message: Message) =>
	Message.match<UpdateReturn>(message, {
		Connected: ({ identity }) => ({
			model: modifyFields(model, {
				status: () => ConnectionStatus.Connected({ identity }),
			}),
		}),
		Reconnected: ({ identity }) => ({
			model: modifyFields(model, {
				status: () => ConnectionStatus.Connected({ identity }),
			}),
		}),
		Disconnected: ({ reason }) => ({
			model: modifyFields(model, {
				status: () => ConnectionStatus.TransportStale({ reason }),
				veil: () => true,
			}),
		}),
		CannotReach: ({ reason }) => ({
			model: modifyFields(model, {
				status: () => ConnectionStatus.CannotReach({ reason }),
				veil: () => false,
			}),
		}),
		FailedSubscription: ({ reason }) => ({
			model: modifyFields(model, {
				status: () => ConnectionStatus.TransportStale({ reason }),
			}),
		}),
		Applied: () => ({
			model: modifyFields(model, {
				veil: () => false,
				arrivalPending: () => true,
			}),
			commands: [HoldArrivalArm()],
		}),
		ReleasedGameConnection: () => ({ model }),
		GotGameChange: ({ summary, events, feed, splits }) =>
			gotGameChange(model, summary, events, feed ?? [], splits ?? []),
		StaleChanged: ({ stale }) => ({
			model: modifyFields(model, {
				hud: (hud) => ({ ...hud, stale }),
			}),
		}),
		ProcessDied: ({ name }) => ({
			model: modifyFields(model, {
				deadProcesses: (dead) => [...dead, name],
			}),
		}),
		CompletedBannerHold: ({ main, sub }) => ({
			model:
				Option.isSome(model.banner) &&
				model.banner.value.main === main &&
				model.banner.value.sub === sub
					? modifyFields(model, { banner: () => Option.none() })
					: model,
		}),
		CompletedLossFlashHold: () => ({
			model: modifyFields(model, { lossFlash: () => false }),
		}),
		CompletedArrivalArmHold: () => ({
			model: modifyFields(model, { arrivalPending: () => false }),
		}),
		Navigated: ({ screen }) => ({
			model: modifyFields(model, {
				screen: () => screen,
				previewTower: () => Option.none(),
				selectedTower: (current) =>
					screen === "inspector" ? selectedOrFirst(model) : current,
			}),
		}),
		SelectedTower: ({ id }) => ({
			model: modifyFields(model, {
				selectedTower: () => Option.some(id),
				previewTower: () => Option.none(),
				screen: () => "inspector",
			}),
		}),
		SelectedTreeNode: ({ id }) => ({
			model: modifyFields(model, { selectedTreeNode: () => Option.some(id) }),
		}),
		PreviewTower: ({ id }) => ({
			model: modifyFields(model, { previewTower: () => Option.some(id) }),
		}),
		ClearPreview: () => ({
			model: modifyFields(model, { previewTower: () => Option.none() }),
		}),
		ClickedRing: () => ({ model }),
	});

// VIEW

const screenLabel = (model: Model): string => {
	if (model.screen === "inspector") {
		return Option.isSome(model.selectedTower)
			? `inspecting tower ${model.selectedTower.value}`
			: "inspector";
	}
	return model.screen === "board"
		? "spectating"
		: model.screen === "feed"
			? "feed"
			: "tech tree";
};

export const view = (model: Model, h: HtmlBuilder<Message>): Document => ({
	title: `Harness TD — ${screenLabel(model)} (wave ${model.hud.wave})`,
	body: h.main(
		[
			h.OnKeyDownPreventDefault((key) =>
				key === "Escape" && model.screen !== "board"
					? Option.some(Message.Navigated({ screen: "board" }))
					: Option.none(),
			),
		],
		model.screen === "board"
			? [
					stripView(model, h, true),
					h.keyed("div")(
						"spectate",
						[h.Class("rig board-down:rig-stacked board-down:rig-flow")],
						[stageView(model, h), railView(model, h)],
					),
				]
			: model.screen === "inspector"
				? [
						h.keyed("div")(
							"inspector-screen",
							[h.Class("screen")],
							[inspectorScreenView(model, h)],
						),
					]
				: model.screen === "feed"
					? [
							h.keyed("div")(
								"feed-screen",
								[h.Class("screen")],
								[feedScreenView(model, h)],
							),
						]
					: [
							h.keyed("div")(
								"tree-screen",
								[h.Class("screen")],
								[treeScreenView(model, h)],
							),
						],
	),
});

// SUBSCRIPTIONS

/** The stale heartbeat: the plate's stale flag is a time predicate, so when
 *  nothing arrives it is re-evaluated on a timer and shipped only on flips.
 *  It opens once the status leaves Connecting. The predicate mirrors
 *  game/projections/hud.ts exactly; the update writes ONLY hud.stale. */
const staleHeartbeatSubscriptions = Subscription.make<Model, Message, GameDb>()(
	(entry) => ({
		staleHeartbeat: entry(
			{ open: Schema.Boolean, stale: Schema.Boolean },
			{
				modelToDependencies: (model) => ({
					open: model.status._tag !== "Connecting",
					stale: model.hud.stale,
				}),
				keepAliveEquivalence: (a, b) => a.open === b.open,
				dependenciesToStream: ({ open }, readDependencies) =>
					Stream.when(
						Stream.filterMap(
							Stream.unfold(0, () =>
								Effect.gen(function* () {
									yield* Effect.sleep(Duration.millis(SHELL.staleHeartbeatMs));
									const gameDb = yield* GameDb;
									const last = getLastWorldAtMs(gameDb.db);
									const actual =
										last === null || gameDb.clock.now() - last > MOTION.staleMs;
									const beat =
										actual === readDependencies().stale
											? Result.failVoid
											: Result.succeed(Message.StaleChanged({ stale: actual }));
									return [beat, 1];
								}),
							),
							Filter.make((beat) => beat),
						),
						Effect.sync(() => open),
					),
			},
		),
	}),
);

export const subscriptions = Subscription.aggregate(
	changeSubscriptions,
	connectionSubscriptions,
	staleHeartbeatSubscriptions,
);
