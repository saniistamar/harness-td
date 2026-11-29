// The arena showcase shell (019 P8.1/P8.3): a foldkit program whose view
// is one full-bleed stage — the shared arena lib's stage mount over the
// scripted world — and a rail that reads the run the script drives: the
// beats, the stopwatch (019 D5 — the only time read), the wave's budget
// and slot marks, the split table and the feed's system rows. Pure in
// the model: the view reads; the sampling subscription folds the store
// into one message ~5 times a second.

import { Duration, Effect, Filter, Result, Schema, Stream } from "effect";
import { type Runtime, Subscription, type Update } from "foldkit";
import type { Document, Html, HtmlBuilder } from "foldkit/html";
import { arenaMount } from "../../../src/arena/mount";
import { soundSeam } from "../../../src/audio/binding";
import {
	type GameStore,
	readFeedRows,
	readWaveSplitRows,
	readWaveState,
	readWorld,
} from "../../../src/game/db/store";
import { borrowGameDb } from "../../../src/shell/db";
import { RUST } from "../../../src/tokens";
import {
	BeatRow,
	type BeatRow as BeatRowType,
	FeedLine,
	type FeedLine as FeedLineType,
	Message,
	type Message as MessageType,
	SlotMarkRow,
	SplitRow,
	type SplitRow as SplitRowType,
} from "./message";

/** The stage's arena mount: the lib's factory bound to the showcase's own
 *  created-once game database and its own message constructors — the
 *  bindings seam, not the product shell. The stage's click is a spectator
 *  read: a pick changes nothing here. */
const StageArenaMount = arenaMount("arena", "stage", {
	borrow: borrowGameDb,
	pickedTower: Message.SelectedTower,
	pickedEnemy: Message.SelectedEnemy,
	died: Message.ProcessDied,
	sound: soundSeam(),
});

/** The slot refill mark (the stage's rule): a ready slot reads its dot;
 *  a refilling one reads the seconds to its next spawn — when a spawn can
 *  happen, never what. */
const slotMark = (
	readyTick: number | undefined,
): { state: "ready" | "refilling"; label: string } =>
	readyTick === undefined || readyTick <= 0
		? { state: "ready", label: "ready" }
		: {
				state: "refilling",
				label: `+${Math.ceil((readyTick * RUST.tickMs) / 1000)}s`,
			};

export const Model = Schema.Struct({
	beat: Schema.String,
	beats: Schema.Array(BeatRow),
	wave: Schema.Number,
	budget: Schema.Number,
	health: Schema.Number,
	elapsedTicks: Schema.Number,
	stopwatch: Schema.String,
	hostiles: Schema.Number,
	slots: Schema.Array(SlotMarkRow),
	splits: Schema.Array(SplitRow),
	feed: Schema.Array(FeedLine),
	died: Schema.Boolean,
});
export type Model = typeof Model.Type;

const pad2 = (n: number): string => String(n).padStart(2, "0");

export const init: Runtime.ApplicationInit<Model, MessageType> = () => ({
	model: {
		beat: "boot",
		beats: [],
		wave: 0,
		budget: 0,
		health: 0,
		elapsedTicks: 0,
		stopwatch: "0000",
		hostiles: 0,
		slots: [],
		splits: [],
		feed: [],
		died: false,
	},
});

export const update = (
	model: Model,
	message: MessageType,
): Update.Return<Model, MessageType> =>
	Message.match<Update.Return<Model, MessageType>>(message, {
		Sampled: (row) => ({
			model: {
				beat: row.beat,
				beats: row.beats,
				wave: row.wave,
				budget: row.budget,
				health: row.health,
				elapsedTicks: row.elapsedTicks,
				stopwatch: row.stopwatch,
				hostiles: row.hostiles,
				slots: row.slots,
				splits: row.splits,
				feed: row.feed,
				died: model.died,
			},
		}),
		SelectedTower: () => ({ model }),
		SelectedEnemy: () => ({ model }),
		ProcessDied: () => ({ model: { ...model, died: true } }),
	});

/** The rail's sample, folded from the store and the script's beat window. */
const sample = (db: GameStore): MessageType => {
	const world = readWorld(db);
	const waveState = readWaveState(db);
	const elapsedTicks =
		world === null
			? 0
			: Number(world.tickNo) - Number(world.runStartTick ?? 0n);
	const secs = Math.max(0, Math.floor((elapsedTicks * RUST.tickMs) / 1000));
	const splits: SplitRowType[] = readWaveSplitRows(db)
		.sort((a, b) => Number(a.clearTick) - Number(b.clearTick))
		.map((s) => ({
			wave: s.wave,
			clearTick: Number(s.clearTick),
			restarts: Number(s.restarts),
		}));
	const feed: FeedLineType[] = readFeedRows(db).map((j) => ({
		tick: Number(j.tick),
		kind: j.kind,
		text: j.text,
	}));
	return Message.Sampled({
		beat: window.__htdArenaBeat ?? "boot",
		beats: window.__htdArenaBeats ?? [],
		wave: world === null ? 0 : world.wave,
		budget: waveState === null ? 0 : waveState.budget,
		health: world === null ? 0 : Math.round(world.health),
		elapsedTicks,
		stopwatch: `${pad2(Math.floor(secs / 60))}:${pad2(secs % 60)}`,
		hostiles: db.store.getRowIds("enemies").length,
		slots: (waveState?.slotReady ?? []).map((ready) => {
			const mark = slotMark(ready);
			return { state: mark.state, label: mark.label };
		}),
		splits,
		feed,
	});
};

const sampleSubscriptions = Subscription.make<Model, MessageType>()(
	(entry) => ({
		sample: entry(
			{ alive: Schema.Boolean },
			{
				modelToDependencies: () => ({ alive: true }),
				keepAliveEquivalence: () => true,
				dependenciesToStream: () =>
					Stream.filterMap(
						Stream.unfold(0, () =>
							Effect.gen(function* () {
								yield* Effect.sleep(Duration.millis(200));
								const { db } = borrowGameDb();
								return [Result.succeed(sample(db)), 1];
							}),
						),
						Filter.make((beat) => beat),
					),
			},
		),
	}),
);

export const subscriptions = sampleSubscriptions;

// ---- the view ----

const beatLabel = (model: Model): string =>
	model.beats.find((b) => b.id === model.beat)?.label ?? "boot";

const beatRowView = (b: BeatRowType, h: HtmlBuilder<MessageType>): Html =>
	h.li(
		[h.Class(`sc-beat-row sc-beat-${b.state}`)],
		[
			h.span([h.Class("sc-beat-dot")], [""]),
			h.span([h.Class("sc-beat-name")], [b.label]),
		],
	);

const splitRowView = (s: SplitRowType, h: HtmlBuilder<MessageType>): Html =>
	h.div(
		[h.Class("sc-split-row")],
		[
			h.span([h.Class("sc-split-wave")], [`w${s.wave}`]),
			h.span([h.Class("sc-split-tick")], [`tick ${s.clearTick}`]),
			h.span(
				[h.Class("sc-split-restarts")],
				[s.restarts > 0 ? `↻${s.restarts}` : ""],
			),
		],
	);

const feedRowView = (j: FeedLineType, h: HtmlBuilder<MessageType>): Html =>
	h.div(
		[h.Class(`sc-feed-row sc-feed-${j.kind}`)],
		[
			h.span([h.Class("sc-feed-kind")], [j.kind]),
			h.span([h.Class("sc-feed-text")], [j.text]),
		],
	);

export const view = (model: Model, h: HtmlBuilder<MessageType>): Document => ({
	title: "harness-td — arena showcase (dev)",
	body: h.main(
		[h.Class("sc-shell")],
		[
			h.header(
				[h.Class("sc-head")],
				[
					h.div(
						[h.Class("sc-headline")],
						[
							h.span([h.Class("sc-brand")], ["harness-td"]),
							h.span([h.Class("sc-slash")], ["/"]),
							h.h1([h.Class("sc-title")], ["arena showcase"]),
						],
					),
					h.div(
						[h.Class("sc-meta")],
						[
							h.span([h.Class("sc-badge")], ["dev only"]),
							h.span([h.Class("sc-badge")], ["scripted battle"]),
							h.span([h.Class("sc-badge")], ["no service"]),
							model.died
								? h.span([h.Class("sc-badge sc-badge-dead")], ["arena died"])
								: h.empty,
						],
					),
				],
			),
			h.section(
				[h.Class("sc-main")],
				[
					// The stage: the shared arena lib's mount point. The product's
					// stage carries the same element shape.
					h.div(
						[h.Class("sc-stage")],
						[
							h.div(
								[
									h.Key("arena"),
									h.Class("arena-mount"),
									h.Attribute("id", "arena-stage"),
									h.OnMount(StageArenaMount()),
								],
								[],
							),
						],
					),
					h.aside(
						[h.Class("sc-rail")],
						[
							h.div(
								[h.Class("sc-stopwatch")],
								[
									h.span([h.Class("sc-label")], ["stopwatch"]),
									h.span([h.Class("sc-clock")], [model.stopwatch]),
								],
							),
							h.div(
								[h.Class("sc-counters")],
								[
									h.div(
										[h.Class("sc-counter")],
										[
											h.span([h.Class("sc-label")], ["wave"]),
											h.span([h.Class("sc-value")], [String(model.wave)]),
										],
									),
									h.div(
										[h.Class("sc-counter")],
										[
											h.span([h.Class("sc-label")], ["budget"]),
											h.span([h.Class("sc-value")], [String(model.budget)]),
										],
									),
									h.div(
										[h.Class("sc-counter")],
										[
											h.span([h.Class("sc-label")], ["health"]),
											h.span([h.Class("sc-value")], [String(model.health)]),
										],
									),
									h.div(
										[h.Class("sc-counter")],
										[
											h.span([h.Class("sc-label")], ["hostiles"]),
											h.span([h.Class("sc-value")], [String(model.hostiles)]),
										],
									),
								],
							),
							h.div(
								[h.Class("sc-slots")],
								[
									h.span([h.Class("sc-label")], ["slots"]),
									h.div(
										[h.Class("sc-slot-row")],
										model.slots.length === 0
											? [h.span([h.Class("sc-value")], ["—"])]
											: model.slots.map((mark) =>
													h.span(
														[h.Class(`sc-slot sc-slot-${mark.state}`)],
														[mark.state === "ready" ? "●" : mark.label],
													),
												),
									),
								],
							),
							h.div(
								[h.Class("sc-beats")],
								[
									h.span([h.Class("sc-label")], ["beats"]),
									h.p([h.Class("sc-beat-now")], [beatLabel(model)]),
									h.ol(
										[h.Class("sc-beat-list")],
										model.beats.map((b) => beatRowView(b, h)),
									),
								],
							),
							h.div(
								[h.Class("sc-splits")],
								[
									h.span([h.Class("sc-label")], ["splits"]),
									model.splits.length === 0
										? h.span([h.Class("sc-value")], ["—"])
										: h.div(
												[h.Class("sc-split-table")],
												model.splits.slice(-6).map((s) => splitRowView(s, h)),
											),
								],
							),
							h.div(
								[h.Class("sc-feed")],
								[
									h.span([h.Class("sc-label")], ["feed"]),
									h.div(
										[h.Class("sc-feed-list")],
										model.feed.length === 0
											? [h.span([h.Class("sc-value")], ["—"])]
											: model.feed.slice(-8).map((j) => feedRowView(j, h)),
									),
								],
							),
						],
					),
				],
			),
		],
	),
});
