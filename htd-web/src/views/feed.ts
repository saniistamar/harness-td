// The journal view: the wave lane unrolled. The journal spectates the
// player: one voice for what the player did and said (`load_accepted`,
// `load_refused`, `place`, `remove`, `purchase`, `reset`, and the posted
// prose under `agent`), one for what the world did back (`leak`,
// `tower_death`, `wave_clear`). No move row, no AI voice, no reason row.
// Beneath the rows, the wave-clear split: the run's cleared waves and the
// tick each cleared on.
//
// Pure in the model: rows and splits ride the model's cursor-incremental
// append; this view reads them and never the store.

import { Array as Arr } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import type { JournalEntryRow } from "../message";
import { Message } from "../message";
import { RUST } from "../tokens";
import { DASH, hasWorld } from "./board";

/** mm:ss over run-relative ticks: the journal's clock is the run. */
export function elapsedText(tick: number, runStartTick: number): string {
	const secs = Math.max(
		0,
		Math.floor(((tick - runStartTick) * RUST.tickMs) / 1000),
	);
	return `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
}

/** The danger kinds (leak, tower death, load refusal) carry the error
 *  family; a refused load is a row state, not a voice. */
const DANGER_KINDS: Record<string, true> = {
	leak: true,
	tower_death: true,
	load_refused: true,
};

/** The world's answers to the player's acts (024 D13). Everything else is
 *  the player's voice — including the posted prose. */
const WORLD_KINDS: Record<string, true> = {
	leak: true,
	tower_death: true,
	wave_clear: true,
};

export type Voice = "player" | "world";

export const voiceOf = (kind: string): Voice =>
	WORLD_KINDS[kind] === true ? "world" : "player";

/** The web's spectator filter. The module keeps the full authoritative
 *  journal; the browser drops per-tick leaks and all but the latest tower
 *  death. What remains is authorship and outcome, not an audit trail. */
export const spectatorRows = (
	rows: ReadonlyArray<JournalEntryRow>,
): ReadonlyArray<JournalEntryRow> => {
	let lastDeathId = -1;
	for (const row of rows) {
		if (row.kind === "tower_death") lastDeathId = row.id;
	}
	return rows.filter(
		(row) =>
			row.kind !== "leak" &&
			(row.kind !== "tower_death" || row.id === lastDeathId),
	);
};

export const journalRow = (
	h: HtmlBuilder<Message>,
	row: JournalEntryRow,
	runStartTick: number,
): Html => {
	const voice = voiceOf(row.kind);
	const danger = DANGER_KINDS[row.kind] === true;
	return h.div(
		[
			h.Class(
				[
					"journal-row",
					voice === "world" ? "voice-world" : "voice-player",
					danger ? "row-danger" : "",
				]
					.filter((part) => part.length > 0)
					.join(" "),
			),
		],
		[
			h.span([h.Class("journal-tick")], [elapsedText(row.tick, runStartTick)]),
			h.span(
				[h.Class("journal-kind")],
				[voice === "world" ? "WORLD" : "PLAYER"],
			),
			h.span(
				[h.Class(row.kind === "agent" ? "journal-prose" : "journal-text")],
				[row.text],
			),
			...(row.kind === "load_refused"
				? [h.span([h.Class("journal-consequence")], ["old program still live"])]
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
			? [h.span([h.Class("journal-empty")], [DASH])]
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
		[h.Class("journal-splits"), h.Attribute("aria-label", "wave splits")],
		[h.div([h.Class("journal-head")], ["splits"]), ...rows],
	);
};

/** The rows container. `limit` trims to the latest rows for the records
 *  summary; `full` lifts the scroll cap on the journal screen. */
export const journalRowsView = (
	model: Model,
	h: HtmlBuilder<Message>,
	limit: number | null,
	full: boolean,
	extraClass = "",
): Html => {
	const runStartTick = model.hud.tick - model.hud.elapsedTicks;
	const world = hasWorld(model.hud);
	const visible = spectatorRows(model.journal);
	const rows = limit === null ? visible : visible.slice(-Math.max(0, limit));
	return h.div(
		[
			h.Class(
				["journal-rows", full ? "journal-rows-full" : "", extraClass]
					.filter(Boolean)
					.join(" "),
			),
			h.Attribute("role", "log"),
		],
		rows.length === 0
			? [h.span([h.Class("journal-empty")], [world ? "no rows yet" : DASH])]
			: rows.flatMap((row) => {
					const line = journalRow(h, row, runStartTick);
					if (row.kind === "wave_clear") {
						return [
							h.div(
								[h.Class("journal-divider")],
								[row.text.split(" · ")[0] ?? "wave"],
							),
							line,
						];
					}
					if (row.kind === "reset") {
						return [
							h.div(
								[h.Class("journal-divider journal-divider-run")],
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

/** The records-column summary: a header that opens the full journal and the
 *  latest rows. */
export const journalSummaryView = (
	model: Model,
	h: HtmlBuilder<Message>,
): Html =>
	h.section(
		[
			h.Class("journal journal-summary"),
			h.Attribute("aria-label", "run journal"),
		],
		[
			h.button(
				[
					h.Class("records-head"),
					h.OnClick(Message.Navigated({ screen: "journal" })),
				],
				["journal"],
			),
			journalRowsView(model, h, 6, false),
		],
	);

/** The full journal screen body: the lane and the splits. */
export const journalScreenBody = (
	model: Model,
	h: HtmlBuilder<Message>,
): Html =>
	h.div(
		[h.Class("journal-screen-body board-down:journal-screen-body-mobile")],
		[
			h.section(
				[h.Class("journal-main"), h.Attribute("aria-label", "run journal")],
				[
					h.div([h.Class("journal-head")], ["journal"]),
					journalRowsView(model, h, null, true),
				],
			),
			h.aside(
				[h.Class("journal-side"), h.Attribute("aria-label", "wave splits")],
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
	rows: ReadonlyArray<JournalEntryRow>,
): ReadonlyArray<JournalEntryRow> => {
	let start = 0;
	for (let i = 0; i < rows.length; i += 1) {
		if (rows[i]?.kind === "reset") start = i + 1;
	}
	return rows.slice(start);
};

const beatsForRun = (
	rows: ReadonlyArray<JournalEntryRow>,
): ReadonlyArray<Beat> =>
	rows
		.slice(-24)
		.reverse()
		.map((row) => ({ kind: row.kind, tick: row.tick, text: row.text }));

export const tickerView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const runStartTick = model.hud.tick - model.hud.elapsedTicks;
	const beats = beatsForRun(spectatorRows(currentRunRows(model.journal)));
	return h.div(
		[
			h.Class("ticker-rows board-down:ticker-rows"),
			h.Attribute("role", "log"),
			h.Attribute("aria-label", "current run beats"),
		],
		beats.length === 0
			? [
					h.span(
						[h.Class("journal-empty")],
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
