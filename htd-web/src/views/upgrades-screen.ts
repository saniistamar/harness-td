// The Upgrades screen (027 D12, PNG 3): the two scaling ladders as
// horizontal bars — the tier counters ride the players rows — with the
// detail panel for the selected ladder beneath. No unlock tree exists:
// the two ladders are the whole tree, and the agent buys; the browser
// reads.

import { Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import { LADDERS, type LadderNode, ladderNextCost } from "../game/ladders";
import type { Model } from "../main";
import { Message } from "../message";

/** The bars' display labels — the data's ids, said the PNG's way. */
const LABELS: Record<LadderNode["id"], string> = {
	energyTier: "energy cap",
	towerTier: "tower cap",
};

/** One player row of the hud's players. */
type PlayerRow = Model["hud"]["players"][number];

const statRow = (h: HtmlBuilder<Message>, label: string, value: string): Html =>
	h.div(
		[h.Class("stat-row")],
		[
			h.b([h.Class("stat-label")], [label]),
			h.span([h.Class("stat-value")], [value]),
		],
	);

/** One ladder's horizontal bar: the held tiers as filled notches, a
 *  bounded ladder's remaining tiers hollow (state on shape: filled
 *  owned, hollow available). A click selects the ladder for the detail
 *  panel. */
const ladderBar = (
	model: Model,
	player: PlayerRow,
	ladder: LadderNode,
	h: HtmlBuilder<Message>,
): Html => {
	const tier = player[ladder.id];
	const cap = ladder.id === "energyTier" ? player.energyCap : player.towerCap;
	const chosenLadder = model.upgradeLadder;
	const selected = Option.isSome(chosenLadder)
		? chosenLadder.value === ladder.id
		: false;
	const slots = ladder.bound ?? tier;
	const notches = Array.from({ length: slots }, (_, i) => i < tier);
	return h.button(
		[
			h.Class(
				["ladder", selected ? "ladder-selected" : ""].filter(Boolean).join(" "),
			),
			h.Attribute("aria-pressed", String(selected)),
			h.Attribute("aria-label", ladder.label),
			h.OnClick(Message.UpgradeLadderSelected({ ladder: ladder.id })),
		],
		[
			h.b([h.Class("stat-label")], [LABELS[ladder.id]]),
			h.span(
				[h.Class("ladder-track")],
				notches.map((held) =>
					h.span(
						[h.Class(`ladder-notch${held ? " ladder-notch-held" : ""}`)],
						[],
					),
				),
			),
			h.span([h.Class("ladder-read")], [`tier ${tier} · cap ${cap}`]),
		],
	);
};

/** The selected ladder's detail panel (PNG 3's lower plate): the held
 *  tier, the cap it holds, the next tier's price off the data — or the
 *  bound's maxed read. */
const detailPanel = (
	model: Model,
	player: PlayerRow,
	h: HtmlBuilder<Message>,
): Html => {
	const chosen = model.upgradeLadder;
	const ladder = Option.isSome(chosen)
		? LADDERS.find((entry) => entry.id === chosen.value)
		: undefined;
	const rows: Html[] =
		ladder === undefined
			? [h.span([h.Class("panel-empty")], ["no ladder selected — click a bar"])]
			: [
					statRow(h, LABELS[ladder.id], `tier ${player[ladder.id]}`),
					statRow(h, "per tier", `+${ladder.amount} cap`),
					...(ladder.bound !== null && player[ladder.id] >= ladder.bound
						? [statRow(h, "next", `maxed — ${ladder.bound} tiers`)]
						: [
								statRow(
									h,
									"next",
									`tier ${player[ladder.id] + 1} · ${ladderNextCost(ladder, player[ladder.id])}c`,
								),
							]),
				];
	return h.section(
		[h.Class("ladder-detail"), h.Attribute("aria-label", "selected upgrade")],
		[h.div([h.Class("panel-head")], ["selected upgrade"]), ...rows],
	);
};

/** The Upgrades screen (027 D12, PNG 3). */
export const upgradesScreenView = (
	model: Model,
	h: HtmlBuilder<Message>,
): Html => {
	const selectedId = model.upgradePlayer;
	const selected = model.hud.players.find((p) =>
		Option.isSome(selectedId) ? p.id === selectedId.value : false,
	);
	const chosen = selected ?? model.hud.players[0];
	const ladders: Html[] =
		chosen === undefined
			? []
			: [
					h.div(
						[h.Class("ladders"), h.Attribute("aria-label", "ladders")],
						LADDERS.map((ladder) => ladderBar(model, chosen, ladder, h)),
					),
					detailPanel(model, chosen, h),
				];
	const body: Html[] =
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
									h.Class(
										[
											"player-chip",
											player.id === chosen?.id ? "player-chip-selected" : "",
										]
											.filter(Boolean)
											.join(" "),
									),
									h.Attribute("style", `color: ${player.colour}`),
									h.Attribute("aria-pressed", String(player.id === chosen?.id)),
									h.OnClick(Message.UpgradePlayerSelected({ id: player.id })),
								],
								[player.name],
							),
						),
					),
					...ladders,
				];
	return h.keyed("div")(
		"upgrades",
		[h.Class("screen")],
		[
			h.div([h.Class("screen-head")], ["upgrades"]),
			h.div([h.Class("screen-body")], body),
		],
	);
};
