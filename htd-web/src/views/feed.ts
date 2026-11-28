// The feed view: the wave lane unrolled. The feed spectates the
// player: one voice for what the player did and said (`load_accepted`,
// `load_refused`, `place`, `remove`, `purchase`, `reset`, and the posted
// prose under `agent`), one for what the world did back (`leak`,
// `core_death`, `wave_clear`). No move row, no AI voice, no reason row.
// Beneath the rows, the wave-clear split: the run's cleared waves and the
// tick each cleared on.
//
// Pure in the model: rows and splits ride the model's cursor-incremental
// append; this view reads them and never the store.

import { Array as Arr } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import type { FeedEntryRow } from "../message";
import { Message } from "../message";
import { RUST } from "../tokens";
import { DASH, hasWorld } from "./board";

/** mm:ss over run-relative ticks: the feed's clock is the run. */
export function elapsedText(tick: number, runStartTick: number): string {
	const secs = Math.max(
		0,
		Math.floor(((tick - runStartTick) * RUST.tickMs) / 1000),
	);
	return `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
}

/** The danger kinds (leak, core death, load refusal) carry the error
 *  family; a refused load is a row state, not a voice. */
const DANGER_KINDS: Record<string, true> = {
	leak: true,
	core_death: true,
	load_refused: true,
};

/** The world's answers to the player's acts (024 D13). Everything else is
 *  the player's voice — including the posted prose. */
const WORLD_KINDS: Record<string, true> = {
	leak: true,
	core_death: true,
	wave_clear: true,
};

export type Voice = "player" | "world";

export const voiceOf = (kind: string): Voice =>
	WORLD_KINDS[kind] === true ? "world" : "player";

/** The web's spectator filter. The sim keeps the full authoritative
 *  feed; the browser drops per-tick leaks and all but the latest core
 *  death. What remains is authorship and outcome, not an audit trail. */
export const spectatorRows = (
	rows: ReadonlyArray<FeedEntryRow>,
): ReadonlyArray<FeedEntryRow> => {
	let lastDeathId = -1;
	for (const row of rows) {
		if (row.kind === "core_death") lastDeathId = row.id;
	}
	return rows.filter(
		(row) =>
			row.kind !== "leak" &&
			(row.kind !== "core_death" || row.id === lastDeathId),
	);
};

export const feedRow = (
	h: HtmlBuilder<Message>,
	row: FeedEntryRow,
	runStartTick: number,
): Html => {
	const voice = voiceOf(row.kind);
	const danger = DANGER_KINDS[row.kind] === true;
	return h.div(
		[
			h.Class(
				[
					"feed-row",
					voice === "world" ? "voice-world" : "voice-player",
					danger ? "row-danger" : "",
				]
					.filter((part) => part.length > 0)
					.join(" "),
			),
		],
		[
			h.span([h.Class("feed-tick")], [elapsedText(row.tick, runStartTick)]),
			h.span(
				[h.Class("feed-kind")],
				[voice === "world" ? "WORLD" : "PLAYER"],
			),
			h.span(
				[h.Class(row.kind === "agent" ? "feed-prose" : "feed-text")],
				[row.text],
			),
			...(row.kind === "load_refused"
				? [h.span([h.Class("feed-consequence")], ["old program still live"])]
				: []),
		],
	);
};

/** The wave-clear split: the run's cleared waves, each with its clear time
 *  and its own deaths (the difference against the previous split). */
export const splitText = (
	wave: number,
	clearTick: number,
	restarts: number,
	prevRestarts: number,
	runStartTick: number,
): string =>
	`w${wave} · ${elapsedText(clearTick, runStartTick)} · +${
		restarts - prevRestarts
	} restarts`;

export const splitsView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const runSplits = Arr.filter(
		model.splits,
		(split) => split.run === model.hud.runOrdinal,
	);
	const runStartTick = model.hud.tick - model.hud.elapsedTicks;
	const rows: Array<Html> =
		runSplits.length === 0
			? [h.span([h.Class("feed-empty")], [DASH])]
			: runSplits.map((split, i) => {
					const prev = i > 0 ? (runSplits[i - 1]?.restarts ?? 0) : 0;
					return h.div(
						[h.Class("split-row")],
						[
							h.span(
								[h.Class("split-line")],
								[
									splitText(
										split.wave,
										split.clearTick,
										split.restarts,
										prev,
										runStartTick,
									),
								],
							),
						],
					);
				});
	return h.div(
		[h.Class("feed-splits"), h.Attribute("aria-label", "wave splits")],
		[h.div([h.Class("feed-head")], ["splits"]), ...rows],
	);
};

/** The rows container. `limit` trims to the latest rows for the records
 *  summary; `full` lifts the scroll cap on the feed screen. */
export const feedRowsView = (
	model: Model,
	h: HtmlBuilder<Message>,
	limit: number | null,
	full: boolean,
	extraClass = "",
): Html => {
	const runStartTick = model.hud.tick - model.hud.elapsedTicks;
	const world = hasWorld(model.hud);
	const visible = spectatorRows(model.feed);
	const rows = limit === null ? visible : visible.slice(-Math.max(0, limit));
	return h.div(
		[
			h.Class(
				["feed-rows", full ? "feed-rows-full" : "", extraClass]
					.filter(Boolean)
					.join(" "),
			),
			h.Attribute("role", "log"),
		],
		rows.length === 0
			? [h.span([h.Class("feed-empty")], [world ? "no rows yet" : DASH])]
			: rows.flatMap((row) => {
					const line = feedRow(h, row, runStartTick);
					if (row.kind === "wave_clear") {
						return [
							h.div(
								[h.Class("feed-divider")],
								[row.text.split(" · ")[0] ?? "wave"],
							),
							line,
						];
					}
					if (row.kind === "reset") {
						return [
							h.div(
								[h.Class("feed-divider feed-divider-run")],
								[
									row.text.includes("run ")
										? `run ${row.text.split("run ")[1]?.split(" ")[0] ?? ""}`
										: "new run",
								],
							),
							line,
						];
					}
					return [line];
				}),
	);
};

/** The records-column summary: a header that opens the full feed and the
 *  latest rows. */
export const feedSummaryView = (
	model: Model,
	h: HtmlBuilder<Message>,
): Html =>
	h.section(
		[
			h.Class("feed feed-summary"),
			h.Attribute("aria-label", "run feed"),
		],
		[
			h.button(
				[
					h.Class("records-head"),
					h.OnClick(Message.Navigated({ screen: "feed" })),
				],
				["feed"],
			),
			feedRowsView(model, h, 6, false),
		],
	);

/** The full feed screen body: the lane and the splits. */
export const feedScreenBody = (
	model: Model,
	h: HtmlBuilder<Message>,
): Html =>
	h.div(
		[h.Class("feed-screen-body board-down:feed-screen-body-mobile")],
		[
			h.section(
				[h.Class("feed-main"), h.Attribute("aria-label", "run feed")],
				[
					h.div([h.Class("feed-head")], ["feed"]),
					feedRowsView(model, h, null, true),
				],
			),
			h.aside(
				[h.Class("feed-side"), h.Attribute("aria-label", "wave splits")],
				[splitsView(model, h)],
			),
		],
	);

/** The rail's chat is a short read of authorship and outcome, not a log.
 *  Leaks and repeated deaths are filtered before this view; each remaining
 *  row is one message, newest at the bottom. */
interface Beat {
	readonly kind: string;
	readonly tick: number;
	readonly text: string;
}

const currentRunRows = (
	rows: ReadonlyArray<FeedEntryRow>,
): ReadonlyArray<FeedEntryRow> => {
	let start = 0;
	for (let i = 0; i < rows.length; i += 1) {
		if (rows[i]?.kind === "reset") start = i + 1;
	}
	return rows.slice(start);
};

const beatsForRun = (
	rows: ReadonlyArray<FeedEntryRow>,
): ReadonlyArray<Beat> =>
	rows
		.slice(-24)
		.reverse()
		.map((row) => ({ kind: row.kind, tick: row.tick, text: row.text }));

export const tickerView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const runStartTick = model.hud.tick - model.hud.elapsedTicks;
	const beats = beatsForRun(spectatorRows(currentRunRows(model.feed)));
	return h.div(
		[
			h.Class("ticker-rows board-down:ticker-rows"),
			h.Attribute("role", "log"),
			h.Attribute("aria-label", "current run beats"),
		],
		beats.length === 0
			? [
					h.span(
						[h.Class("feed-empty")],
						[hasWorld(model.hud) ? "nothing to report yet" : DASH],
					),
				]
			: beats.map((beat) => {
					const agent = voiceOf(beat.kind) === "player";
					const danger = DANGER_KINDS[beat.kind] === true;
					return h.div(
						[
							h.Class(
								[
									"ticker-beat",
									agent ? "chat-agent" : "chat-world",
									agent ? "ticker-prose" : "",
									danger ? "row-danger" : "",
								]
									.filter(Boolean)
									.join(" "),
							),
						],
						[
							h.span(
								[h.Class("ticker-tick")],
								[elapsedText(beat.tick, runStartTick)],
							),
							h.span([h.Class("ticker-kind")], [agent ? "PLAYER" : "WORLD"]),
							h.span([h.Class("ticker-text")], [beat.text]),
						],
					);
				}),
	);
};
