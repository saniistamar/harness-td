// The shell (008 P6.3): model, update, view. The model carries shell state
// and the HUD summary only — the connection, the game database, and any
// program draft live outside it (008 D2). The game world arrives as one
// GotGameChange message per qualifying transaction (P6.2); the update
// carries the selection rules (W2, W11), the honest push states (W4), the
// event grammar (W10 with the swap line and the arrival banner), and the
// effect gating (W8). Timers are commands inside their scope: the banner
// hold, the toast hold, the loss flash, and the push debounce.

import {
	Array as Arr,
	Duration,
	Effect,
	Equal,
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
import { ArmPlacement, ClearPlacement } from "./arena/channel";
import { getLastWorldAtMs } from "./game/db/store";
import { modifierLine } from "./game/grammar";
import {
	type GameEventRow,
	HudSummaryRow,
	Message,
	type RefusalRow as Refusal,
	RefusalRow,
	type HudSummaryRow as Summary,
} from "./message";
import { PlaceModule, PushProgram } from "./shell/command";
import {
	connectionSubscriptions,
	type GameConnectionService,
} from "./shell/connection";
import { GameDb } from "./shell/db";
import { feedSubscriptions } from "./shell/feed";
import { ARENA, MOTION, SHELL } from "./tokens";
import { boardView } from "./views/board";
import { stageView } from "./views/stage";

// MODEL

/** The connection status (D17, R6): a transport-stale drop waits on the
 *  SDK's automatic reconnect; cannot-reach means the first connection
 *  failed and the SDK will not retry — reload is the remedy. */
export const ConnectionStatus = defineTaggedUnion({
	Connecting: {},
	Connected: { identity: Schema.String },
	TransportStale: { reason: Schema.String },
	CannotReach: { reason: Schema.String },
});
export type ConnectionStatus = typeof ConnectionStatus.Type;

/** Spectate-first is the product (008 D8); play opens the workspace. */
export const Mode = defineTaggedUnion({
	Spectate: {},
	Play: {},
});
export type Mode = typeof Mode.Type;

/** The honest push states (W4): nothing flips calm against a refused chip,
 *  and "pushed ✓" holds until the next edit (W10). */
export const PushState = defineTaggedUnion({
	Idle: {},
	Pushing: {},
	Pushed: {},
	Refused: { refusals: Schema.Array(RefusalRow) },
	Failed: { reason: Schema.String },
});
export type PushState = typeof PushState.Type;

const BannerRow = Schema.Struct({ main: Schema.String, sub: Schema.String });

export const Model = Schema.Struct({
	status: ConnectionStatus,
	mode: Mode,
	selectedModule: Schema.Option(Schema.Number),
	push: PushState,
	banner: Schema.Option(BannerRow),
	toast: Schema.Option(Schema.Array(RefusalRow)),
	veil: Schema.Boolean,
	/** The applied batch's arrival is waiting for its summary (008 D7). */
	arrivalPending: Schema.Boolean,
	lossFlash: Schema.Boolean,
	hud: HudSummaryRow,
	cursor: Schema.Number,
	/** R4: the dead-process plate names every process that reported death —
	 *  a second death cannot hide the first. */
	deadProcesses: Schema.Array(Schema.String),
	/** W10: the archetype debut is once per session — the gate lives here. */
	shieldSeen: Schema.Boolean,
	/** W12: placement armed — the arena draws the guide ring and the next
	 *  ring click places. The arena learns it through the R7 channel. */
	placing: Schema.Boolean,
});
export type Model = typeof Model.Type;

const emptySummary: Summary = {
	wave: 0,
	tick: 0,
	modifier: null,
	roster: [],
	counters: { integrity: 0, resource: 0, kills: 0, waveKills: 0 },
	highest: 0,
	// The W14 window is null until the feed holds two samples — "—" renders.
	incomePerMin: null,
	degraded: false,
	stale: false,
	restarts: 0,
};

// INIT

export const init: Runtime.ApplicationInit<Model, Message> = () => ({
	model: {
		status: ConnectionStatus.Connecting(),
		mode: Mode.Spectate(),
		selectedModule: Option.none(),
		push: PushState.Idle(),
		banner: Option.none(),
		toast: Option.none(),
		veil: false,
		arrivalPending: false,
		lossFlash: false,
		hud: emptySummary,
		cursor: 0,
		deadProcesses: [],
		shieldSeen: false,
		placing: false,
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

export const HoldToast = Command.define("HoldToast", {
	args: { refusals: Schema.Array(RefusalRow) },
	messages: [Message.CompletedToastHold],
	execute: ({ refusals }) =>
		Effect.sleep(Duration.millis(SHELL.toastMs)).pipe(
			Effect.as(Message.CompletedToastHold({ refusals })),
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

/** W4: the edits settle before the push; a newer edit interrupts the
 *  settle in flight, so only the last edit reaches PushProgram. */
export const SettlePush = Command.define("SettlePush", {
	args: { programJson: Schema.String },
	messages: [Message.CompletedPushSettle],
	interrupt: true,
	execute: ({ programJson }) =>
		Effect.sleep(Duration.millis(SHELL.pushDebounceMs)).pipe(
			Effect.as(Message.CompletedPushSettle({ programJson })),
		),
});

// UPDATE

type UpdateReturn = Update.Return<Model, Message, GameConnectionService>;

const transportRow = (reason: string): Refusal => ({
	code: "",
	text: reason,
	validation: false,
});

const rosterIds = (summary: Summary): Array<number> =>
	Arr.map(summary.roster, (module) => module.id);

/** W2/W11 carried exactly (app.ts:147-163): a valid selection is sticky —
 *  it survives every transaction untouched. An insert adopts the INCOMING
 *  module only when the held selection is null or no longer live; the
 *  removal of the selected module (or any other fall to null) adopts the
 *  lowest live module right there. When a batch both removes the selected
 *  module and inserts fresh ones, the removal rule wins — the old client's
 *  reset batches deliver inserts-first, so the deletion had the last word.
 *  Among several inserts in one batch the lowest is adopted: batch order is
 *  not a contract (008 D5), so no incoming order exists to prefer. */
const keepSelected = (before: Model, after: Summary): Option.Option<number> => {
	const afterIds = rosterIds(after);
	const held = before.selectedModule;
	if (Option.isSome(held) && Arr.contains(afterIds, held.value)) {
		return held;
	}
	const selectionRemoved = Option.isSome(held);
	const beforeIds = rosterIds(before.hud);
	const inserted = Arr.filter(afterIds, (id) => !Arr.contains(beforeIds, id));
	if (selectionRemoved) {
		return Arr.head(Arr.sort(afterIds, Order.Number));
	}
	if (Arr.isReadonlyArrayNonEmpty(inserted)) {
		return Arr.head(Arr.sort(inserted, Order.Number));
	}
	return Arr.head(Arr.sort(afterIds, Order.Number));
};

/** The push target resolves at push time: the selected module if it still
 *  lives, otherwise the lowest live module. */
const pushTarget = (model: Model): Option.Option<number> => {
	const chosen = Option.filter(model.selectedModule, (id) =>
		Arr.contains(rosterIds(model.hud), id),
	);
	return Option.isSome(chosen)
		? chosen
		: Arr.head(Arr.sort(rosterIds(model.hud), Order.Number));
};

const refusedPush = (
	model: Model,
	refusals: ReadonlyArray<Refusal>,
): UpdateReturn => ({
	model: modifyFields(model, {
		push: () => PushState.Refused({ refusals }),
		toast: () => Option.some(refusals),
	}),
	commands: [HoldToast({ refusals })],
});

const failedPush = (model: Model, reason: string): UpdateReturn => {
	const refusals = [transportRow(reason)];
	return {
		model: modifyFields(model, {
			push: () => PushState.Failed({ reason }),
			toast: () => Option.some(refusals),
		}),
		commands: [HoldToast({ refusals })],
	};
};

const refusedCommand = (
	model: Model,
	refusals: ReadonlyArray<Refusal>,
): UpdateReturn => ({
	model: modifyFields(model, { toast: () => Option.some(refusals) }),
	commands: [HoldToast({ refusals })],
});

const failedCommand = (model: Model, reason: string): UpdateReturn =>
	refusedCommand(model, [transportRow(reason)]);

const startPush = (model: Model, programJson: string): UpdateReturn => {
	const target = pushTarget(model);
	if (Option.isNone(target)) {
		return {
			model: modifyFields(model, {
				push: () =>
					PushState.Refused({
						refusals: [
							{
								code: "E_NO_MODULE",
								text: "no module to program yet",
								validation: true,
							},
						],
					}),
			}),
		};
	}
	return {
		model,
		commands: [PushProgram({ moduleId: target.value, programJson })],
	};
};

// 006 D2 carried over (W10): the wave's rolled modifier in the module's
// voice — `modifierLine` lives in game/grammar.ts since 008 P7.3 (with its
// five tests); the update composes it into the arrival banner.
const gotGameChange = (
	model: Model,
	summary: Summary,
	events: ReadonlyArray<GameEventRow>,
): UpdateReturn => {
	// Events since the model's cursor: a duplicate feed delivery (the cursor
	// not yet advanced) carries nothing new, so the grammar is idempotent.
	const fresh = Arr.filter(events, (event) => event.seq > model.cursor);

	// The W10 grammar. The previous summary is the seen state, so the boot
	// summary (zeros) announces nothing.
	let banner = model.banner;
	let flash = false;
	if (model.hud.wave !== 0 && summary.wave !== model.hud.wave) {
		banner = Option.some({ main: `wave ${summary.wave}`, sub: "" });
	}
	if (model.hud.restarts !== 0 && summary.restarts > model.hud.restarts) {
		banner = Option.some({
			main: "wave lost — the tower rebuilds",
			sub: `restarts: ${summary.restarts}`,
		});
		flash = true;
	}
	// The swap line (008 D8): a module's program goes live. The copy fits
	// its own instrument — past the cascade budget the headline beat would
	// demote to the plain plate (008 P7.5), so no "'s" and no "is".
	const swap = Arr.findLast(fresh, (event) => event.kind === "swapped");
	if (Option.isSome(swap)) {
		banner = Option.some({
			main: `module ${swap.value.id} program live`,
			sub: "",
		});
	}
	// W10: the archetype debut — once per session, the first SPAWNED shield
	// raises it (app.ts:168-173); a gone shield never debuts.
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
	// The arrival banner (008 D7): the first summary after an applied batch
	// states the wave, the roll, and the restarts. It rides the summary —
	// the Applied message itself cannot know the batch it arrived with.
	if (model.arrivalPending) {
		const line = modifierLine(summary.modifier);
		banner = Option.some({
			main: `wave ${summary.wave}`,
			sub: `${line ?? "steady"} · restarts ${summary.restarts}`,
		});
	}

	return {
		model: modifyFields(model, {
			hud: () => summary,
			banner: () => banner,
			lossFlash: (was) => was || flash,
			shieldSeen: () => shieldSeen,
			arrivalPending: () => false,
			selectedModule: () => keepSelected(model, summary),
			cursor: (cursor) => {
				const last = Arr.last(fresh);
				return Option.isSome(last) ? last.value.seq : cursor;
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
		// D17: both connects land connected — the plate has no reconnected
		// state, the grammar's arrival banner rides Applied.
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
		// R6: cannot-reach is its own state — the veil's "reconnecting" copy
		// would lie, so a terminal ending lifts it.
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
		// W8: the applied batch lands silent in the handlers (R5); the shell
		// drops the veil and arms the arrival banner for the summary that
		// follows the batch. The arm expires: an applied batch over a frozen
		// world fires no summary to consume it.
		Applied: () => ({
			model: modifyFields(model, {
				veil: () => false,
				arrivalPending: () => true,
			}),
			commands: [HoldArrivalArm()],
		}),
		ReleasedGameConnection: () => ({ model }),
		GotGameChange: ({ summary, events }) =>
			gotGameChange(model, summary, events),
		// The heartbeat writes ONLY the plate's current health — never the
		// arrival arm, whose lifetime is its own.
		StaleChanged: ({ stale }) => ({
			model: modifyFields(model, {
				hud: (hud) => ({ ...hud, stale }),
			}),
		}),
		// R4: the plate names every process that reported death.
		ProcessDied: ({ name }) => ({
			model: modifyFields(model, {
				deadProcesses: (dead) => [...dead, name],
			}),
		}),
		EditedProgram: ({ programJson }) => ({
			model: modifyFields(model, { push: () => PushState.Pushing() }),
			commands: [
				SettlePush.Interrupt(() =>
					Message.CompletedCancelSettlePush({ programJson }),
				),
			],
		}),
		CompletedCancelSettlePush: ({ programJson }) => ({
			model,
			commands: [SettlePush({ programJson })],
		}),
		CompletedPushSettle: ({ programJson }) => startPush(model, programJson),
		// W10: "pushed ✓" persists until the next edit.
		SucceededPushProgram: () => ({
			model: modifyFields(model, { push: () => PushState.Pushed() }),
		}),
		RefusedPushProgram: ({ refusals }) => refusedPush(model, refusals),
		FailedPushProgram: ({ reason }) => failedPush(model, reason),
		SucceededPlaceModule: () => ({ model }),
		RefusedPlaceModule: ({ refusals }) => refusedCommand(model, refusals),
		FailedPlaceModule: ({ reason }) => failedCommand(model, reason),
		SucceededRemoveModule: () => ({ model }),
		RefusedRemoveModule: ({ refusals }) => refusedCommand(model, refusals),
		FailedRemoveModule: ({ reason }) => failedCommand(model, reason),
		SucceededResetWorld: () => ({ model }),
		RefusedResetWorld: ({ refusals }) => refusedCommand(model, refusals),
		FailedResetWorld: ({ reason }) => failedCommand(model, reason),
		// A stale hold may not clear a younger banner (W10: beats never fight).
		CompletedBannerHold: ({ main, sub }) => ({
			model:
				Option.isSome(model.banner) &&
				model.banner.value.main === main &&
				model.banner.value.sub === sub
					? modifyFields(model, { banner: () => Option.none() })
					: model,
		}),
		CompletedToastHold: ({ refusals }) => ({
			model:
				Option.isSome(model.toast) && Equal.equals(model.toast.value, refusals)
					? modifyFields(model, { toast: () => Option.none() })
					: model,
		}),
		CompletedLossFlashHold: () => ({
			model: modifyFields(model, { lossFlash: () => false }),
		}),
		CompletedArrivalArmHold: () => ({
			model: modifyFields(model, { arrivalPending: () => false }),
		}),
		ClickedPlay: () => ({
			model: modifyFields(model, {
				mode: () => Mode.Play(),
				// W12: play arms placement — the gate is the arena's agency
				// until the workspace lands (P9); a ring click places at the
				// click angle on the place ring.
				placing: () => true,
			}),
			commands: [ArmPlacement()],
		}),
		ClickedSpectate: () => ({
			model: modifyFields(model, {
				mode: () => Mode.Spectate(),
				placing: () => false,
			}),
			commands: [ClearPlacement()],
		}),
		SelectedModule: ({ id }) => ({
			model: modifyFields(model, { selectedModule: () => Option.some(id) }),
		}),
		// The arena's upward channel (P8.2, R7): a ring click while armed —
		// place at the click angle on the place ring, disarm, and clear the
		// arena's guide ring through the downward channel.
		ClickedRing: ({ angle }) => ({
			model: modifyFields(model, { placing: () => false }),
			commands: [
				ClearPlacement(),
				PlaceModule({
					x: Math.cos(angle) * ARENA.placeRing,
					y: Math.sin(angle) * ARENA.placeRing,
				}),
			],
		}),
		// The downward channel's completions: the model's `placing` flag is
		// the truth; the completions only record the dispatch.
		CompletedPlacementArm: () => ({ model }),
		CompletedPlacementClear: () => ({ model }),
	});

// VIEW

const modeLabel = (mode: Mode): string =>
	Mode.match(mode, {
		Spectate: () => "spectating",
		Play: () => "playing",
	});

// The Board rig (008 P7.3): stage + board, spectate-first (D8). The views
// read the model — stage.ts carries the arena mount point, the veil, the
// banner, and the toast; board.ts carries the cabinet with the status plate
// and the gate. Escape closes the workspace (D13: the gate reports
// `aria-expanded`); the handler runs only while play mode is open.

export const view = (model: Model, h: HtmlBuilder<Message>): Document => ({
	title: `Harness TD — ${modeLabel(model.mode)} (wave ${model.hud.wave})`,
	body: h.main(
		[
			h.Class("rig board-down:rig-stacked"),
			h.OnKeyDownPreventDefault((key) =>
				key === "Escape" && model.mode._tag === "Play"
					? Option.some(Message.ClickedSpectate())
					: Option.none(),
			),
		],
		[stageView(model, h), boardView(model, h)],
	),
});

// SUBSCRIPTIONS

/** The stale heartbeat (D7): the plate's stale flag is a time predicate,
 *  so when nothing arrives it is re-evaluated on a timer and shipped only
 *  on flips. It opens once the status leaves Connecting — before that, no
 *  world is expected. The predicate mirrors game/projections/hud.ts
 *  exactly; the update writes ONLY hud.stale from it. */
const staleHeartbeatSubscriptions = Subscription.make<Model, Message, GameDb>()(
	(entry) => ({
		staleHeartbeat: entry(
			{ open: Schema.Boolean, stale: Schema.Boolean },
			{
				modelToDependencies: (model) => ({
					open: model.status._tag !== "Connecting",
					stale: model.hud.stale,
				}),
				// Only `open` restarts the stream; stale flips ride
				// readDependencies so the ticker keeps running across them.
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
	feedSubscriptions,
	connectionSubscriptions,
	staleHeartbeatSubscriptions,
);
