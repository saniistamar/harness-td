// The feed rail (027 D11/D12): the memory — comments, actions and events
// on one arrival-ordered timeline, newest toward the working area. Every
// row carries its author (system or player, colour-coded), its name and
// the structured details; world rows say `world`. The rail is the only
// scrolling region on the screen, collapsed by the handle on its inner
// edge. The spectator filter (the per-tick leaks and all but the latest
// Core death) keeps authorship and outcome, not an audit.

import { Array as Arr } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import type { FeedEntryRow, HudPlayer } from "../message";
import { Message } from "../message";
import { RUST } from "../tokens";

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

/** The row's class (027 D11): `agent` posts are comments; the player
 *  reducers' rows are actions; the world's answers are events. An unknown
 *  kind follows its author. */
export const rowClass = (row: FeedEntryRow): "comment" | "action" | "event" => {
	if (row.kind === "agent") return "comment";
	const actions = ["place", "load_accepted", "load_refused", "remove", "purchase"];
	if (Arr.contains(actions, row.kind)) return "action";
	return row.actor === 0 ? "event" : "action";
};

/** The author behind a row: the player row for a player id, the world
 *  voice for 0 (R33: ids mint from 1, so 0 is never a player). */
const authorOf = (
	row: FeedEntryRow,
	players: ReadonlyArray<HudPlayer>,
): { name: string; colour: string | null } => {
	const player = players.find((p) => p.id === row.actor);
	if (player !== undefined) return { name: player.name, colour: player.colour };
	return { name: "world", colour: null };
};

/** mm:ss over run-relative ticks: the feed's clock is the run. */
export const elapsedText = (tick: number, runStartTick: number): string => {
	const secs = Math.max(
		0,
		Math.floor(((tick - runStartTick) * RUST.tickMs) / 1000),
	);
	return `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
};

const DANGER_KINDS: Record<string, true> = {
	leak: true,
	core_death: true,
	load_refused: true,
};

export const feedRow = (
	h: HtmlBuilder<Message>,
	row: FeedEntryRow,
	runStartTick: number,
	players: ReadonlyArray<HudPlayer>,
): Html => {
	const kind = rowClass(row);
	const author = authorOf(row, players);
	const danger = DANGER_KINDS[row.kind] === true;
	return h.div(
		[
			h.Class(
				[
					"feed-row",
					`feed-${kind}`,
					author.colour === null ? "feed-world" : "feed-player",
					danger ? "row-danger" : "",
				]
					.filter(Boolean)
					.join(" "),
			),
		],
		[
			// The author: a colour chip for a player, the world's plain name
			// for the system voice.
			author.colour === null
				? h.span([h.Class("feed-author")], [author.name])
				: h.span(
						[h.Class("feed-author")],
						[
							h.i([
								h.Class("feed-chip"),
								h.Attribute("style", `background: ${author.colour}`),
								h.Attribute("aria-hidden", "true"),
							]),
							h.span([h.Class("feed-author-name")], [author.name]),
						],
					),
			h.span([h.Class("feed-text")], [row.text]),
			...(row.details.length > 0
				? [h.span([h.Class("feed-details")], [row.details])]
				: []),
			h.span(
				[h.Class("feed-tick")],
				[elapsedText(row.tick, runStartTick)],
			),
		],
	);
};

/** The rail's body: the arrival-ordered timeline, newest at the bottom —
 *  toward the working area. */
export const feedRowsView = (
	model: Model,
	h: HtmlBuilder<Message>,
): Html => {
	const runStartTick = model.hud.tick - model.hud.elapsedTicks;
	const rows = spectatorRows(model.feed);
	return h.div(
		[h.Class("feed-rows"), h.Attribute("role", "log")],
		rows.length === 0
			? [
					h.span(
						[h.Class("feed-empty")],
						[
							model.hud.wave !== 0
								? "no rows yet"
								: "the feed arrives with the world",
						],
					),
				]
			: rows.map((row) => feedRow(h, row, runStartTick, model.hud.players)),
	);
};

/** The feed rail: the three classes' timeline and the collapse handle on
 *  the inner edge (027 D12). Collapsed, the rail folds to the handle. */
export const feedRailView = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.aside(
		[
			h.Class(["feed-rail", model.railOpen ? "" : "feed-rail-closed"].filter(Boolean).join(" ")),
			h.Attribute("aria-label", "feed"),
		],
		[
			h.div(
				[h.Class("feed-scroll")],
				[
					h.div([h.Class("feed-head")], ["feed"]),
					feedRowsView(model, h),
				],
			),
			h.button(
				[
					h.Class("rail-handle"),
					h.Attribute(
						"aria-label",
						model.railOpen ? "collapse the feed" : "expand the feed",
					),
					h.Attribute("aria-expanded", String(model.railOpen)),
					h.OnClick(Message.RailToggled()),
				],
				[],
			),
		],
	);
