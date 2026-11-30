// The shell: model, update, view. The browser is a spectator (027 D5): the
// model carries the connection, the HUD summary, the feed, the reading
// screen, the selection, and the rail. The game world arrives as one
// GotGameChange message per qualifying transaction; the change
// subscriptions own the reads. The ONE mutation is the pregame start
// (027 D5): SendStart calls the `start` reducer through the module
// bindings connection and no other call exists in the tree.

import {
	Array as Arr,
	Duration,
	Effect,
	Filter,
	Option,
	Result,
	Schema,
	Stream,
} from "effect";
import { Command, type Runtime, Subscription, type Update } from "foldkit";
import type { Document, HtmlBuilder } from "foldkit/html";
import { defineTaggedUnion } from "foldkit/schema";
import { modifyFields } from "foldkit/struct";
import { borrowAudio } from "./audio/service";
import { getLastWorldAtMs, readEnemyRead } from "./game/db/store";
import {
	EnemyReadRow,
	FeedEntryRow,
	type GameEventRow,
	HudSummaryRow,
	Message,
	Screen,
	Selection,
	type HudSummaryRow as Summary,
} from "./message";

/** The selection's row type (the schema's inferred record). */
type SelectionRow = typeof Selection.Type;
/** The selected enemy's read row type. */
type EnemyRead = typeof EnemyReadRow.Type;

import { changeSubscriptions } from "./shell/changes";
import {
	connectionSubscriptions,
	type GameConnectionService,
	GameConnectionTag,
} from "./shell/connection";
import { GameDb } from "./shell/db";
import { MOTION, SHELL } from "./tokens";
import { gameView } from "./views/game";
import { modulesScreenView } from "./views/modules-screen";
import { navbarView } from "./views/navbar";
import { pregameView } from "./views/pregame";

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

const BannerRow = Schema.Struct({
	main: Schema.String,
	sub: Schema.String,
	/** A tower event's owner hue (R46): the sub-line's colour chip. */
	subColour: Schema.NullOr(Schema.String),
});

export const Model = Schema.Struct({
	status: ConnectionStatus,
	/** The reading screen: game or modules. */
	screen: Screen,
	/** The selection (027 R7): a Tower, a player or an enemy. */
	selection: Schema.Option(Selection),
	/** The selected enemy's store read — resolved at selection time and
	 *  refreshed with every change while the selection holds. */
	enemyRead: Schema.NullOr(EnemyReadRow),
	/** The Modules screen's player filter — none reads every player's runs
	 *  (027 D12, PNG 2). */
	modulesPlayer: Schema.Option(Schema.Number),
	/** The Modules screen's loaded/not toggle: on, the list drops the idle
	 *  towers and reads only what runs. */
	modulesLoadedOnly: Schema.Boolean,
	/** The banner showing now (R46): the queue's head. */
	banner: Schema.Option(BannerRow),
	/** The banners waiting their hold (R46: the queue — a burst lands
	 *  every announcement sequentially, no fold drops). */
	bannerQueue: Schema.Array(BannerRow),
	/** The pregame plate's connection lines (R45): the capture harness
	 *  injects them as query params; empty renders nothing. */
	joinUrl: Schema.String,
	joinCode: Schema.String,
	veil: Schema.Boolean,
	/** The page's voice (the navbar's switch): the sound is the
	 *  spectator's choice, and the page starts closed. */
	muted: Schema.Boolean,
	/** The first change after a (re)connect is the replay: it lays the
	 *  baseline and announces nothing (F2 — a mid-run join never
	 *  re-announces the rows it did not witness). */
	synced: Schema.Boolean,
	hud: HudSummaryRow,
	cursor: Schema.Number,
	/** The dead-process plate names every process that reported death — a
	 *  second death cannot hide the first. */
	deadProcesses: Schema.Array(Schema.String),
	/** The archetype debut is once per session — the gate lives here. */
	shieldSeen: Schema.Boolean,
	/** The feed, appended cursor-incrementally. */
	feed: Schema.Array(FeedEntryRow),
	feedCursor: Schema.Number,
});
export type Model = typeof Model.Type;

const emptySummary: Summary = {
	wave: 0,
	tick: 0,
	phase: "Pregame",
	boss: false,
	strength: 0,
	roster: [],
	players: [],
	counters: { health: 0, kills: 0, deaths: 0, waveKills: 0 },
	stale: false,
	restarts: 0,
	elapsedTicks: 0,
	runOrdinal: 0,
};

// INIT

/** R45: the pregame plate's URL and code, injected as query params (`url`,
 *  `code`) — the capture harness's channel; the sim needs nothing. */
const plateParams = (): { joinUrl: string; joinCode: string } => {
	if (typeof location === "undefined") return { joinUrl: "", joinCode: "" };
	const params = new URLSearchParams(location.search);
	return {
		joinUrl: params.get("url") ?? "",
		joinCode: params.get("code") ?? "",
	};
};

export const init: Runtime.ApplicationInit<Model, Message> = () => ({
	model: {
		status: ConnectionStatus.Connecting(),
		screen: "game",
		selection: Option.none(),
		enemyRead: null,
		modulesPlayer: Option.none(),
		modulesLoadedOnly: false,
		banner: Option.none(),
		bannerQueue: [],
		joinUrl: plateParams().joinUrl,
		joinCode: plateParams().joinCode,
		veil: false,
		muted: true,
		synced: false,
		hud: emptySummary,
		cursor: 0,
		deadProcesses: [],
		shieldSeen: false,
		feed: [],
		feedCursor: 0,
	},
});

// TIMER COMMANDS

export const HoldBanner = Command.define("HoldBanner", {
	args: {
		main: Schema.String,
		sub: Schema.String,
		subColour: Schema.NullOr(Schema.String),
	},
	messages: [Message.CompletedBannerHold],
	execute: ({ main, sub, subColour }) =>
		Effect.sleep(Duration.millis(SHELL.bannerMs)).pipe(
			Effect.as(Message.CompletedBannerHold({ main, sub, subColour })),
		),
});

// THE ONE MUTATION (027 D5)

/** The pregame start: the browser's only reducer call. The button is
 *  plainly ungated (the disabled-at-empty face is R8's); the reducer
 *  refuses an empty roster and the phase flips on the world row. */
export const SendStart = Command.define("SendStart", {
	messages: [Message.StartSent],
	execute: Effect.gen(function* () {
		// The reducer refuses an empty roster (R8); the phase flip arrives
		// on the world row. A connection not yet acquired sends nothing —
		// the watch stays in pregame and the navbar truth says why.
		const sent = yield* GameConnectionTag.get.pipe(
			Effect.catchTag("ResourceNotAvailable", () => Effect.succeed(null)),
		);
		if (sent !== null) sent.conn.reducers.start({});
		return Message.StartSent();
	}),
});

/** The service's join code, only while the world is pregame. The endpoint
 *  answers 404 once the run starts, so a running page never asks. */
export const FetchJoinCode = Command.define("FetchJoinCode", {
	messages: [Message.JoinCodeFetched],
	execute: Effect.gen(function* () {
		const origin =
			typeof location === "undefined" ? "" : location.origin;
		const code = yield* Effect.promise(async () => {
			try {
				const response = await fetch(`${origin}/join-code`, {
					headers: { accept: "application/json" },
				});
				if (!response.ok) return "";
				const body = (await response.json()) as { code?: unknown };
				return typeof body.code === "string" ? body.code : "";
			} catch {
				return "";
			}
		});
		return Message.JoinCodeFetched({ code });
	}),
});

// THE PAGE'S VOICE

/** The navbar's sound switch: the model flips, the command applies it to
 *  the borrowed audio service. The page starts muted — the sound is the
 *  spectator's choice, and a closed page holds no audio context at all. */
export const ApplyMute = Command.define("ApplyMute", {
	args: { muted: Schema.Boolean },
	messages: [Message.MuteApplied],
	execute: ({ muted }) =>
		Effect.sync(() => {
			borrowAudio().setMuted(muted);
			return Message.MuteApplied({ muted });
		}),
});

// THE SELECTION'S STORE READ (027 R7)

/** Resolves a fresh enemy selection's viewer fields off the store: the
 *  glyph's kind, the health pair, the boss pool index and the spawn wave
 *  (the tint and the magnitude resolve from the snapshot's pool). The
 *  store's `readEnemyRead` answers; a dead row reads null and the
 *  selection clears. */
export const ResolveEnemy = Command.define("ResolveEnemy", {
	args: { id: Schema.String },
	messages: [Message.EnemyResolved],
	execute: ({ id }) =>
		Effect.gen(function* () {
			const gameDb = yield* GameDb;
			return Message.EnemyResolved({
				read: readEnemyRead(gameDb.db, id),
			});
		}),
});

// UPDATE

type UpdateReturn = Update.Return<
	Model,
	Message,
	GameConnectionService | GameDb
>;

const rosterIds = (summary: Summary): Array<number> =>
	Arr.map(summary.roster, (tower) => tower.id);

/** A valid selection is sticky across transactions: a Tower survives while
 *  its row lives, a player while its roster spot does. A dead enemy's
 *  selection clears (the resolved read answers null). */
const keepSelected = (
	before: Model,
	after: Summary,
): {
	selection: Option.Option<SelectionRow>;
	enemyRead: EnemyRead | null;
} => {
	const held = before.selection;
	if (Option.isNone(held)) return { selection: held, enemyRead: null };
	const value = held.value;
	if (value.tag === "tower") {
		return Arr.contains(rosterIds(after), value.id)
			? { selection: held, enemyRead: null }
			: { selection: Option.none(), enemyRead: null };
	}
	if (value.tag === "player") {
		return Arr.some(after.players, (p) => p.id === value.id)
			? { selection: held, enemyRead: null }
			: { selection: Option.none(), enemyRead: null };
	}
	return {
		selection: before.enemyRead === null ? Option.none() : held,
		enemyRead: before.enemyRead,
	};
};

const gotGameChange = (
	model: Model,
	summary: Summary,
	events: ReadonlyArray<GameEventRow>,
	feed: ReadonlyArray<FeedEntryRow> = [],
	selectedEnemy: EnemyRead | null | undefined = undefined,
): UpdateReturn => {
	const fresh = Arr.filter(events, (event) => event.seq > model.cursor);

	// F2: the first change after a (re)connect is the replay — it lays the
	// baseline and announces nothing, so a mid-run join never re-announces
	// the rows it did not witness. Pregame announces nothing: the banner is
	// the run's voice, and the run begins at start.
	const live = model.synced && summary.phase === "Running";

	// The banners this change announces (R46): every beat lands — the
	// queue holds them and the stage plays them sequentially, so a burst
	// never drops a fold. The tower event's sub-line pins its owner
	// (name + colour chip).
	const banners: Array<typeof BannerRow.Type> = [];
	if (live && model.hud.wave !== 0 && summary.wave !== model.hud.wave) {
		banners.push({ main: `wave ${summary.wave}`, sub: "", subColour: null });
	}
	if (
		live &&
		model.hud.restarts !== 0 &&
		summary.restarts > model.hud.restarts
	) {
		banners.push({
			main: "wave lost — the core rebuilds",
			sub: `restarts: ${summary.restarts}`,
			subColour: null,
		});
	}
	const swap = Arr.findLast(fresh, (event) => event.kind === "swapped");
	if (live && Option.isSome(swap)) {
		// The tower's owner (R46): the roster row joins the event's tower
		// id to the owning player's name and hue.
		const owner = model.hud.roster.find(
			(entry) => entry.id === Number(swap.value.id),
		)?.owner;
		const player = model.hud.players.find((p) => p.id === owner);
		banners.push({
			main: `tower ${swap.value.id} program live`,
			sub: player?.name ?? "",
			subColour: player?.colour ?? null,
		});
	}
	const debut = Arr.findFirst(
		fresh,
		(event) => event.kind === "spawned" && event.enemyKind === "shield",
	);
	let shieldSeen = model.shieldSeen;
	if (live && Option.isSome(debut) && !shieldSeen) {
		shieldSeen = true;
		// The name only (027 R49, DESIGN :186): the archetype shows its
		// glyph and formation — never a printed reason.
		banners.push({
			main: "new archetype: shield",
			sub: "",
			subColour: null,
		});
	}
	// Only the banners the shell has not already shown or queued land; the
	// head shows now, the rest wait their hold.
	const additions = banners.filter(
		(b) =>
			!(
				Option.isSome(model.banner) &&
				model.banner.value.main === b.main &&
				model.banner.value.sub === b.sub
			) && !model.bannerQueue.some((q) => q.main === b.main && q.sub === b.sub),
	);
	const head = additions[0];
	const showing = Option.isSome(model.banner)
		? model.banner
		: head !== undefined
			? Option.some(head)
			: Option.none();
	const queue = Option.isSome(model.banner)
		? [...model.bannerQueue, ...additions]
		: additions.slice(1);

	// A same-tick fold updates the row in place; merge by id so the folded
	// text replaces the earlier row and the feed's re-ship never duplicates.
	const feedById = new Map(model.feed.map((row) => [row.id, row]));
	for (const row of feed) feedById.set(row.id, row);
	const appendedFeed =
		feedById.size === model.feed.length && feed.length === 0
			? model.feed
			: [...feedById.values()].sort((a, b) => a.id - b.id).slice(-256);

	const kept = keepSelected(model, summary);
	const enemyHeld =
		Option.isSome(model.selection) && model.selection.value.tag === "enemy";
	// An absent read says nothing; an explicit null says the row is gone —
	// the selection clears on it.
	const enemyRead = enemyHeld
		? selectedEnemy === undefined
			? kept.enemyRead
			: selectedEnemy
		: null;
	const enemyGone = enemyHeld && selectedEnemy === null;

	return {
		model: modifyFields(model, {
			hud: () => summary,
			banner: () => showing,
			bannerQueue: () => queue,
			shieldSeen: () => shieldSeen,
			synced: () => true,
			selection: () => (enemyGone ? Option.none() : kept.selection),
			enemyRead: () => enemyRead,
			cursor: (cursor) => {
				const last = Arr.last(fresh);
				return Option.isSome(last) ? last.value.seq : cursor;
			},
			feed: () => appendedFeed,
			feedCursor: () => {
				const last = Arr.last(feed);
				return Option.isSome(last) ? last.value.id : model.feedCursor;
			},
		}),
		commands: [
			...(summary.phase === "Pregame" && model.joinCode.length === 0
				? [FetchJoinCode()]
				: []),
			// Re-hold only on a change: a still-showing banner keeps its
			// timer, a fresh head arms its own (the queue never restarts a
			// hold it did not move).
			...(Option.isSome(showing) &&
			!Option.isSome(model.banner) &&
			head !== undefined
				? [
						HoldBanner({
							main: head.main,
							sub: head.sub,
							subColour: head.subColour,
						}),
					]
				: []),
		],
	};
};

export const update = (model: Model, message: Message) =>
	Message.match<UpdateReturn>(message, {
		Connected: ({ identity }) => ({
			model: modifyFields(model, {
				status: () => ConnectionStatus.Connected({ identity }),
				// The (re)applied batch replays: the first change after this
				// lays the baseline and announces nothing (F2).
				synced: () => false,
			}),
		}),
		Reconnected: ({ identity }) => ({
			model: modifyFields(model, {
				status: () => ConnectionStatus.Connected({ identity }),
				synced: () => false,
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
			}),
		}),
		ReleasedGameConnection: () => ({ model }),
		GotGameChange: ({ summary, events, feed, selected }) =>
			gotGameChange(model, summary, events, feed ?? [], selected),
		JoinCodeFetched: ({ code }) => ({
			model: modifyFields(model, {
				joinCode: () => (code.length > 0 ? code : model.joinCode),
			}),
		}),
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
		CompletedBannerHold: ({ main, sub }) => {
			const showing = model.banner;
			if (
				!Option.isSome(showing) ||
				showing.value.main !== main ||
				showing.value.sub !== sub
			) {
				// A stale beat cannot clear a younger banner.
				return { model };
			}
			const [next, ...rest] = model.bannerQueue;
			return {
				model: modifyFields(model, {
					banner: () =>
						next !== undefined ? Option.some(next) : Option.none(),
					bannerQueue: () => rest,
				}),
				commands:
					next !== undefined
						? [
								HoldBanner({
									main: next.main,
									sub: next.sub,
									subColour: next.subColour,
								}),
							]
						: [],
			};
		},
		Navigated: ({ screen }) => ({
			model: modifyFields(model, { screen: () => screen }),
		}),
		SelectedTower: ({ id }) => ({
			model: modifyFields(model, {
				selection: () => Option.some({ tag: "tower" as const, id }),
				enemyRead: () => null,
			}),
		}),
		SelectedPlayer: ({ id }) => ({
			model: modifyFields(model, {
				selection: () => Option.some({ tag: "player" as const, id }),
				enemyRead: () => null,
			}),
		}),
		SelectedEnemy: ({ id }) => ({
			model: modifyFields(model, {
				selection: () => Option.some({ tag: "enemy" as const, id }),
				enemyRead: () => null,
			}),
			commands: [ResolveEnemy({ id })],
		}),
		SelectionCleared: () => ({
			model: modifyFields(model, {
				selection: () => Option.none(),
				enemyRead: () => null,
			}),
		}),
		EnemyResolved: ({ read }) => ({
			model:
				Option.isSome(model.selection) && model.selection.value.tag === "enemy"
					? modifyFields(model, { enemyRead: () => read })
					: model,
		}),
		ModulesPlayerSelected: ({ id }) => ({
			model: modifyFields(model, {
				modulesPlayer: () => (id === null ? Option.none() : Option.some(id)),
			}),
		}),
		ModulesLoadedToggled: () => ({
			model: modifyFields(model, {
				modulesLoadedOnly: (only) => !only,
			}),
		}),
		StartRequested: () => ({
			model,
			commands: [SendStart()],
		}),
		StartSent: () => ({ model }),
		// The switch: the request opens the command and the applied record
		// closes it (027 D5's shape) — the model follows what the player
		// actually did, so the navbar never claims a voice the page does
		// not have.
		MuteToggled: () => ({
			model,
			commands: [ApplyMute({ muted: !model.muted })],
		}),
		MuteApplied: ({ muted }) => ({
			model: modifyFields(model, { muted: () => muted }),
		}),
	});

// VIEW

const screenLabel = (model: Model): string =>
	model.screen === "game"
		? model.hud.phase === "Pregame"
			? "pregame"
			: "the game"
		: model.screen;

export const view = (model: Model, h: HtmlBuilder<Message>): Document => ({
	title: `harness-td — ${screenLabel(model)}`,
	body: h.main(
		[
			h.OnKeyDownPreventDefault((key) => {
				if (key !== "Escape") return Option.none();
				// Escape returns to the Game screen and clears the selection
				// (027 D12, DESIGN.md).
				return Option.some(
					model.screen !== "game"
						? Message.Navigated({ screen: "game" })
						: Message.SelectionCleared(),
				);
			}),
		],
		[
			navbarView(model, h),
			model.screen === "game"
				? // The band draws in pregame (027 R44/R49): the shell holds
					// the rig and the overlay, so the bare navbar band above
					// stays visible — the wireframe's "navbar only".
					h.div(
						[h.Class("game-shell")],
						[
							gameView(model, h),
							model.hud.wave !== 0 && model.hud.phase === "Pregame"
								? pregameView(model, h)
								: h.empty,
						],
					)
				: modulesScreenView(model, h),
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
