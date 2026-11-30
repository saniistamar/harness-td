// The Modules screen (027 D12, PNG 2): by player, what runs. The filter
// row (a player picker and the loaded/not toggle), the list of each
// player's Towers with their loaded Modules — name, description, loaded
// when, energy, loaded or not — and the reading area: the program graph
// with the zoomed Tower camera as an overlay, realtime, centred on the
// selected Tower as drawn. Read-only: the browser never mutates here.

import { Array as Arr, Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import { TowerCameraMount } from "../arena/mounts";
import { InspectorCanvasMount } from "../canvas/mount";
import type { Model } from "../main";
import { Message } from "../message";
import { playerLabel } from "./player-name";

/** The draw reads in whole energy at the sizes the data authors. */
const drawText = (draw: number): string =>
	Number.isInteger(draw) ? `${draw}` : draw.toFixed(1);

/** The selected Tower's id, or null — the reading area and the camera
 *  answer the one selection the shell carries. */
const selectedTower = (model: Model): number | null => {
	const selection = model.selection;
	return Option.isSome(selection) && selection.value.tag === "tower"
		? selection.value.id
		: null;
};

/** One run row: a Tower and its loaded Module, two lines — the Tower,
 *  its name and its state read first; the Module's summary and its
 *  numbers under it. */
const runRow = (
	model: Model,
	tower: Model["hud"]["roster"][number],
	h: HtmlBuilder<Message>,
): Html => {
	const selected = selectedTower(model) === tower.id;
	return h.button(
		[
			h.Class(
				["modules-row", selected ? "modules-row-selected" : ""]
					.filter(Boolean)
					.join(" "),
			),
			h.Attribute("aria-pressed", String(selected)),
			h.OnClick(Message.SelectedTower({ id: tower.id })),
		],
		[
			h.span(
				[h.Class("modules-row-head")],
				[
					h.span([h.Class("modules-tower")], [`tower ${tower.id}`]),
					h.span([h.Class(`tower-mark mark-${tower.program}`)], []),
					...(tower.label.length > 0
						? [h.span([h.Class("modules-name")], [tower.label])]
						: []),
					h.span([h.Class("modules-state")], [tower.program]),
				],
			),
			h.span(
				[h.Class("modules-row-sub")],
				[
					h.span(
						[h.Class("modules-desc")],
						[tower.summary.length > 0 ? tower.summary : "—"],
					),
					h.span([h.Class("modules-sep")], ["·"]),
					h.span([h.Class("modules-meta")], [`draw ${drawText(tower.draw)}`]),
					h.span([h.Class("modules-sep")], ["·"]),
					// F8: tick 0 is a real tick (a pre-start staged load accepts at
					// start's tick 0) — the read never hides it behind a dash.
					h.span([h.Class("modules-meta")], [`tick ${tower.loadedTick}`]),
				],
			),
		],
	);
};

/** One player's what-runs section: the player's chip over its Towers'
 *  rows. The loaded/not filter drops the idle towers — what is left is
 *  what runs. */
const playerRuns = (
	model: Model,
	player: Model["hud"]["players"][number],
	h: HtmlBuilder<Message>,
): Html => {
	const towers = Arr.filter(
		model.hud.roster,
		(tower) =>
			tower.owner === player.id &&
			(!model.modulesLoadedOnly || tower.program !== "idle"),
	);
	return h.section(
		[
			h.Class("modules-player"),
			h.Attribute("aria-label", `modules by ${playerLabel(player)}`),
		],
		[
			h.span(
				[
					h.Class("player-chip"),
					h.Attribute("style", `color: ${player.colour}`),
				],
				[playerLabel(player)],
			),
			towers.length === 0
				? h.span([h.Class("panel-empty")], ["no towers yet"])
				: h.div(
						[h.Class("modules-list")],
						Arr.map(towers, (tower) => runRow(model, tower, h)),
					),
		],
	);
};

/** The filter row (PNG 2): the player picker — every player, then one chip
 *  each — and the loaded/not toggle. */
const filterRow = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.div(
		[
			h.Class("modules-filter"),
			h.Attribute("aria-label", "filter by player and loaded or not"),
		],
		[
			h.button(
				[
					h.Class(
						[
							"player-chip",
							Option.isNone(model.modulesPlayer) ? "player-chip-selected" : "",
						]
							.filter(Boolean)
							.join(" "),
					),
					h.Attribute(
						"aria-pressed",
						String(Option.isNone(model.modulesPlayer)),
					),
					h.OnClick(Message.ModulesPlayerSelected({ id: null })),
				],
				["all"],
			),
			...model.hud.players.map((player) =>
				h.button(
					[
						h.Class(
							[
								"player-chip",
								Option.isSome(model.modulesPlayer) &&
								model.modulesPlayer.value === player.id
									? "player-chip-selected"
									: "",
							]
								.filter(Boolean)
								.join(" "),
						),
						h.Attribute("style", `color: ${player.colour}`),
						h.Attribute(
							"aria-pressed",
							String(
								Option.isSome(model.modulesPlayer) &&
									model.modulesPlayer.value === player.id,
							),
						),
						h.OnClick(Message.ModulesPlayerSelected({ id: player.id })),
					],
					[playerLabel(player)],
				),
			),
			h.button(
				[
					h.Class(
						[
							"player-chip",
							model.modulesLoadedOnly ? "player-chip-selected" : "",
						]
							.filter(Boolean)
							.join(" "),
					),
					h.Attribute("aria-pressed", String(model.modulesLoadedOnly)),
					h.OnClick(Message.ModulesLoadedToggled()),
				],
				["loaded only"],
			),
		],
	);

/** The reading area: the zoomed Tower camera as the overlay (top right,
 *  realtime, centred on the selected Tower as drawn) over the program
 *  graph — both read-only mounts over the selected Tower's row. */
const readingArea = (model: Model, h: HtmlBuilder<Message>): Html => {
	const towerId = selectedTower(model);
	return h.section(
		[h.Class("modules-reading"), h.Attribute("aria-label", "module viewer")],
		towerId === null
			? [
					h.span(
						[h.Class("panel-empty")],
						["no module selected — click a tower's row"],
					),
				]
			: [
					h.keyed("div")(
						`tower-cam-${towerId}`,
						[
							h.Class("modules-cam"),
							h.Attribute("aria-label", "tower camera"),
							h.OnMount(TowerCameraMount({ towerId })),
						],
						[],
					),
					h.keyed("div")(
						`tower-graph-${towerId}`,
						[
							h.Class("canvas-host modules-graph"),
							h.Attribute("aria-label", "read-only program graph"),
							h.OnMount(InspectorCanvasMount({ towerId, fit: "actual" })),
						],
						[],
					),
				],
	);
};

/** The Modules screen (027 D12, PNG 2). */
export const modulesScreenView = (
	model: Model,
	h: HtmlBuilder<Message>,
): Html => {
	const filter = model.modulesPlayer;
	const players = Option.isSome(filter)
		? Arr.filter(model.hud.players, (player) => player.id === filter.value)
		: model.hud.players;
	return h.keyed("div")(
		"modules",
		[h.Class("screen")],
		[
			h.div([h.Class("screen-head")], ["modules"]),
			h.div(
				[h.Class("modules-rig")],
				[
					h.div(
						[h.Class("modules-side")],
						[
							filterRow(model, h),
							players.length === 0
								? h.span(
										[h.Class("panel-empty")],
										["no players yet — the roster forms in pregame"],
									)
								: h.div(
										[h.Class("modules-list")],
										Arr.map(players, (player) => playerRuns(model, player, h)),
									),
						],
					),
					readingArea(model, h),
				],
			),
		],
	);
};
