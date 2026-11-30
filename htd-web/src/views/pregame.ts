// The pregame overlay (027 D4/D5/D12, PNG 4): it covers the Game screen,
// not interactable beneath. The brand cascade, the waiting line, the
// injected URL and join code, the roster as players join, the credit rate
// — live until start (R18) — and the start button. The button is the
// browser's ONLY mutation (D5): plainly ungated; it waits for the first
// join (R8's UI face) and the phase flips on the world row.

import type { Html, HtmlBuilder } from "foldkit/html";
import economyJson from "../../../data/game/economy.json";
import type { Model } from "../main";
import { Message } from "../message";
import { bannerCells } from "./overlays";

/** The kill-reward rate at a roster size (027 D6/R18): the data table's
 *  roster−1 slot, read live until `start` locks it on the world. */
export const rateForRoster = (roster: number): number => {
	const rates = economyJson.rateByRosterSize as ReadonlyArray<number>;
	return rates[Math.max(0, Math.min(roster, rates.length) - 1)] ?? 1;
};

export const rateText = (players: number): string => {
	const rate = rateForRoster(Math.max(1, players));
	const noun = players === 1 ? "player" : "players";
	return `Credit rate at ${players} ${noun}: ${rate}x`;
};

export const pregameView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const roster = Math.max(1, model.hud.players.length);
	const rate = rateText(roster);
	const rosterEmpty = model.hud.players.length === 0;
	return h.div(
		[
			h.Class("pregame"),
			h.Role("dialog"),
			h.Attribute("aria-label", "pregame"),
		],
		[
			h.div(
				[h.Class("pregame-plate")],
				[
					// The brand cascade: the wordmark as one flap cell per letter.
					bannerCells({ main: "harness-td" }, h, 24),
					h.p([h.Class("pregame-waiting")], ["waiting for players…"]),
					// R45: the plate carries the URL and the join code as mono lines,
					// so a guest self-serves joining from the TV. The capture harness
					// injects them (query params); without them the plate shows the
					// roster and the rate alone.
					...(model.joinUrl.length > 0
						? [h.span([h.Class("pregame-line")], [model.joinUrl])]
						: []),
					...(model.joinCode.length > 0
						? [
								h.span(
									[h.Class("pregame-line")],
									[`CODE: ${model.joinCode}`],
								),
							]
						: []),
					h.div(
						[h.Class("pregame-roster"), h.Attribute("aria-label", "roster")],
						rosterEmpty
							? [h.span([h.Class("panel-empty")], ["no players yet"])]
							: model.hud.players.map((player) =>
									h.span(
										[
											h.Class("player-chip"),
											h.Attribute("style", `color: ${player.colour}`),
										],
										[player.name],
									),
								),
					),
					h.span([h.Class("pregame-rate")], [rate]),
					// The start button (027 D5/R8): the browser's only mutation,
					// ungated — it waits for the first join.
					h.button(
						[
							h.Class("pregame-start"),
							...(rosterEmpty ? [h.Attribute("disabled", "true")] : []),
							h.OnClick(Message.StartRequested()),
						],
						["start"],
					),
				],
			),
		],
	);
};
