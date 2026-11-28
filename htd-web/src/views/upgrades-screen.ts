// The Upgrades screen (027 D12): the two ladders as scaling reads, per
// player. Read-only: the agent buys; the browser reads. This is the tree
// view's content in the re-cut's vocabulary (the two ladders are the
// whole tree); the polish — bars, the detail panel — lands with the
// screens pass (p3-screens).

import { Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import type { Model } from "../main";
import { Message } from "../message";

const LADDERS = [
	{ tier: "energyTier", cap: "energyCap", label: "energy cap" },
	{ tier: "towerTier", cap: "towerCap", label: "tower cap" },
] as const;

/** The selected player's read: the two ladders' held tiers against the
 *  caps they price. */
export const upgradesScreenView = (
	model: Model,
	h: HtmlBuilder<Message>,
): Html => {
	const selectedId = model.upgradePlayer;
	const selected = model.hud.players.find((p) =>
		Option.isSome(selectedId) ? p.id === selectedId.value : false,
	);
	const chosen = selected ?? model.hud.players[0];
	return h.keyed("div")(
		"upgrades",
		[h.Class("screen")],
		[
			h.div([h.Class("screen-head")], ["upgrades"]),
			h.div(
				[h.Class("screen-body")],
				model.hud.players.length === 0
					? [
							h.span(
								[h.Class("panel-empty")],
								["no players yet — the roster forms in pregame"],
							),
						]
					: [
							h.div(
								[h.Class("player-chips"), h.Attribute("aria-label", "players")],
								model.hud.players.map((player) =>
									h.button(
										[
											h.Class([
												"player-chip",
												player.id === chosen?.id
													? "player-chip-selected"
													: "",
											].filter(Boolean).join(" ")),
											h.Attribute("style", `color: ${player.colour}`),
											h.Attribute(
												"aria-pressed",
												String(player.id === chosen?.id),
											),
											h.OnClick(
												Message.UpgradePlayerSelected({ id: player.id }),
											),
										],
										[player.name],
									),
								),
							),
							chosen === undefined
								? h.empty
								: h.div(
										[h.Class("ladders")],
										LADDERS.map(({ tier, cap, label }) =>
											h.div(
												[h.Class("ladder"), h.Attribute("aria-label", label)],
												[
													h.b([h.Class("stat-label")], [label]),
													h.span(
														[h.Class("stat-value")],
														[
															`tier ${chosen[tier]} · cap ${chosen[cap]}`,
														],
													),
												],
											),
										),
									),
						],
			),
		],
	);
};
