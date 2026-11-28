// The Modules screen (027 D12): what runs — the loaded Modules by player.
// Read-only: the browser never mutates here. The zoomed Tower camera and
// the program-graph reading area land with the screens pass; this file
// carries the honest minimum the wire answers today (p3-shell).

import { Array as Arr } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import type { Message } from "../message";

/** The Modules rows: each player's Towers and their program state —
 *  what runs, by player. */
export const modulesScreenView = (
	model: Model,
	h: HtmlBuilder<Message>,
): Html =>
	h.keyed("div")(
		"modules",
		[h.Class("screen")],
		[
			h.div([h.Class("screen-head")], ["modules"]),
			h.div(
				[h.Class("screen-body")],
				model.hud.players.length === 0
					? [
							h.span(
								[h.Class("panel-empty")],
								["no players yet — the roster forms in pregame"],
							),
						]
					: model.hud.players.map((player) => {
							const towers = Arr.filter(
								model.hud.roster,
								(m) => m.owner === player.id,
							);
							return h.section(
								[
									h.Class("modules-player"),
									h.Attribute("aria-label", `modules by ${player.name}`),
								],
								[
									h.span(
										[
											h.Class("player-chip"),
											h.Attribute("style", `color: ${player.colour}`),
										],
										[player.name],
									),
									towers.length === 0
										? h.span([h.Class("panel-empty")], ["no towers yet"])
										: h.div(
												[h.Class("modules-list")],
												towers.map((m) =>
													h.div(
														[h.Class("modules-row")],
														[
															h.span([h.Class("modules-tower")], [
																`tower ${m.id}`,
															]),
															h.span(
																[h.Class(`tower-mark mark-${m.program}`)],
																[],
															),
															h.span([h.Class("modules-state")], [m.program]),
														],
													),
												),
											),
								],
							);
						}),
			),
		],
	);
