// The pregame overlay (027 D4/D5/D12, PNG 4): it covers the Game screen,
// not interactable beneath. The brand cascade, the waiting line, the join
// steps, the roster as players join, the kill-reward rate — live until
// start (R18) — and the start button. The button is the browser's ONLY
// mutation (D5): plainly ungated; it waits for the first join (R8's UI
// face) and the phase flips on the world row.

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

/** The join steps (027 D13): numbered mono lines — the party's door, in
 *  the workspace's own words. */
const JOIN_STEPS = [
	"1 · htd init — the url, the code, then a name",
	"2 · a name joins; an existing name resumes or shares",
	"3 · pi · /play — the agent hangs until start",
] as const;

export const pregameView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const rate = rateForRoster(Math.max(1, model.hud.players.length));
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
					h.ol(
						[h.Class("pregame-steps")],
						JOIN_STEPS.map((step) => h.li([], [step])),
					),
					// R45: the plate carries the URL and the join code as mono lines
					// beside the join steps, so a guest self-serves joining from the
					// TV. The capture harness injects them (query params); without
					// them the plate shows the steps alone.
					...(model.joinUrl.length > 0
						? [h.span([h.Class("pregame-line")], [model.joinUrl])]
						: []),
					...(model.joinCode.length > 0
						? [h.span([h.Class("pregame-line")], [model.joinCode])]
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
					h.span(
						[h.Class("pregame-rate")],
						[`kill reward ×${rate} at this roster`],
					),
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
