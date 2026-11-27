// The journal view (018 P6.3): the wave lane unrolled. The two voices the
// table carries (018 D6) — the system rows (mono, the ten kinds) and the
// agent prose (body type, the `agent` kind posted through post_journal).
// No AI voice, no reason row: the composition reads through the journal's
// wave-clear row and the fired spawns, never a printed reason. Beneath the
// rows, the wave-clear split: the run's cleared waves and the tick each
// cleared on — the split the stopwatch reads (018 D5, R48: a wave's own
// deaths are the difference against the previous split's restart count).
//
// Pure in the model: rows and splits ride the model's cursor-incremental
// append; this view reads them and never the store.

import { Array as Arr } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import type { JournalEntryRow, Message } from "../message";
import { RUST } from "../tokens";
import { DASH, hasWorld } from "./board";

/** mm:ss over run-relative ticks: the journal's clock is the world's, and
 *  the world's clock is the run (018 D5). A row before the run row's zero
 *  (none today — init issues run 1 at tick 0) reads absolute. */
export function elapsedText(tick: number, runStartTick: number): string {
	const secs = Math.max(
		0,
		Math.floor(((tick - runStartTick) * RUST.tickMs) / 1000),
	);
	return `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
}

/** One journal line: kind label, voice class. The agent kind is the prose
 *  voice; every system kind renders mono. The danger kinds (leak, tower
 *  death, wave restart, load refusal) carry the error family. */
const DANGER_KINDS: Record<string, true> = {
	leak: true,
	tower_death: true,
	wave_restart: true,
	load_refused: true,
};

export const voiceOf = (kind: string): "system" | "agent" =>
	kind === "agent" ? "agent" : "system";

const journalRow = (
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
					voice === "agent" ? "voice-agent" : "voice-system",
					danger ? "row-danger" : "",
				]
					.filter((part) => part.length > 0)
					.join(" "),
			),
		],
		[
			h.span([h.Class("journal-tick")], [elapsedText(row.tick, runStartTick)]),
			h.span([h.Class("journal-kind")], [row.kind]),
			h.span(
				[h.Class(voice === "agent" ? "journal-prose" : "journal-text")],
				[row.text],
			),
		],
	);
};

/** The wave-clear split: the run's cleared waves, each with its clear time
 *  and its own deaths (the difference against the previous split — R48). */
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

const splitsView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const runSplits = Arr.filter(
		model.splits,
		(split) => split.run === model.hud.runOrdinal,
	);
	const runStartTick = model.hud.tick - model.hud.elapsedTicks;
	const rows: Array<Html> =
		runSplits.length === 0
			? [h.span([h.Class("journal-empty")], [DASH])]
			: runSplits.map((split, i) => {
					// R48: the wave's own deaths are the difference against the
					// previous split (0 at the run's first wave).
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

export const journalView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const runStartTick = model.hud.tick - model.hud.elapsedTicks;
	const world = hasWorld(model.hud);
	return h.aside(
		[
			h.Class("journal board-down:journal-stacked"),
			h.Attribute("aria-label", "run journal"),
		],
		[
			h.div([h.Class("board-plate")], ["journal"]),
			splitsView(model, h),
			h.div(
				[h.Class("journal-rows"), h.Attribute("role", "log")],
				model.journal.length === 0
					? [h.span([h.Class("journal-empty")], [world ? "no rows yet" : DASH])]
					: model.journal.map((row) => journalRow(h, row, runStartTick)),
			),
		],
	);
};
