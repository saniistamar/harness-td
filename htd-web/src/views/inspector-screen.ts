// The inspector screen: the read-only canvas of the selected tower, the
// roster, the shared energy pool, the ledger and the live branch. No
// palette, library, placement, removal or reset control exists here.

import { Array as Arr, Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import { InspectorCanvasMount } from "../canvas/mount";
import type { Model } from "../main";
import { Message } from "../message";
import { DASH } from "./board";
import { feedRowsView } from "./feed";
import { stripView } from "./strip";

/** The pool's fraction full, 0..1 — the meter's fill. */
export const poolFrac = (
	live: number,
	reserved: number,
	cap: number,
): number => (cap <= 0 ? 0 : Math.min(1, (live + reserved) / cap));

const SEGMENTS = 24;

const rosterPanel = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.section(
		[h.Class("inspector-towers"), h.Attribute("aria-label", "tower roster")],
		[
			h.div([h.Class("inspector-head")], ["towers"]),
			...(model.hud.roster.length === 0
				? [h.span([h.Class("inspector-empty")], ["no towers yet"])]
				: model.hud.roster.map((entry) => {
						const selected =
							Option.isSome(model.selectedTower) &&
							model.selectedTower.value === entry.id;
						return h.button(
							[
								h.Class(
									[
										"inspector-tower",
										selected ? "inspector-tower-selected" : "",
									]
										.filter(Boolean)
										.join(" "),
								),
								h.Attribute("aria-pressed", String(selected)),
								h.OnClick(Message.SelectedTower({ id: entry.id })),
							],
							[
								h.span([h.Class("roster-id")], [`tower ${entry.id}`]),
								h.span(
									[h.Class("roster-state-label")],
									[entry.program.toUpperCase()],
								),
								h.span([h.Class("inspector-draw")], [`${entry.draw}e`]),
								h.span(
									[
										h.Class(`tower-mark mark-${entry.program}`),
										h.Attribute("aria-hidden", "true"),
									],
									[],
								),
							],
						);
					})),
		],
	);

const energyPanel = (model: Model, h: HtmlBuilder<Message>): Html => {
	const { live, reserved, cap } = model.hud.energy;
	const frac = poolFrac(live, reserved, cap);
	const liveFilled = Math.round(poolFrac(live, 0, cap) * SEGMENTS);
	const filled = Math.round(frac * SEGMENTS);
	return h.section(
		[h.Class("energy-panel"), h.Attribute("aria-label", "shared energy pool")],
		[
			h.div([h.Class("inspector-head")], ["energy · shared pool"]),
			h.div(
				[h.Class("pool-read")],
				[`${live + reserved} / ${cap} — live ${live} · reserved ${reserved}`],
			),
			h.div(
				[
					h.Class("pool-bar"),
					h.Attribute("role", "img"),
					h.Attribute("aria-label", `pool ${Math.round(frac * 100)}% full`),
				],
				Arr.makeBy(SEGMENTS, (i) =>
					h.i(
						[
							h.Class(
								i < liveFilled
									? "pool-seg pool-seg-live"
									: i < filled
										? "pool-seg pool-seg-reserved"
										: "pool-seg",
							),
						],
						[],
					),
				),
			),
		],
	);
};

const ledger = (
	h: HtmlBuilder<Message>,
	tower: Model["hud"]["roster"][number] | null,
): Html => {
	return h.section(
		[h.Class("ledger"), h.Attribute("aria-label", "tower ledger")],
		[
			h.div(
				[h.Class("ledger-head")],
				[
					h.span([], ["ledger"]),
					h.span(
						[],
						[
							tower === null
								? "no tower"
								: `tower ${tower.id} · ${tower.program}`,
						],
					),
				],
			),
			h.div(
				[h.Class("ledger-grid board-down:ledger-grid-mobile")],
				[
					ledgerCell(h, "energy", tower === null ? DASH : `${tower.draw}e`),
					ledgerCell(
						h,
						"frame ticks",
						tower === null || tower.frameTicks === 0
							? DASH
							: String(tower.frameTicks),
					),
					ledgerCell(
						h,
						"bytes used",
						tower === null
							? DASH
							: `${tower.bytes.toLocaleString()} / 65,536`,
					),
					ledgerCell(
						h,
						"diff vs running",
						tower === null
							? DASH
							: tower.pendingDraw === 0
								? "same"
								: tower.pendingDraw === tower.draw
									? "staged · same draw"
									: tower.pendingDraw > tower.draw
										? `staged +${tower.pendingDraw - tower.draw}e`
										: `staged −${tower.draw - tower.pendingDraw}e`,
					),
				],
			),
		],
	);
};

const ledgerCell = (
	h: HtmlBuilder<Message>,
	label: string,
	value: string,
): Html =>
	h.div(
		[h.Class("ledger-cell")],
		[
			h.div([h.Class("ledger-label")], [label]),
			h.div([h.Class("ledger-value")], [value]),
		],
	);

const liveBranch = (
	h: HtmlBuilder<Message>,
	tower: Model["hud"]["roster"][number] | null,
): Html =>
	h.section(
		[h.Class("live-branch"), h.Attribute("aria-label", "live branch")],
		[
			h.span([h.Class("live-branch-label")], ["live branch"]),
			h.span(
				[],
				[
					tower === null
						? DASH
						: `node · ${tower.currentNode === "" ? DASH : tower.currentNode} · weapon · ${
								tower.frameWeapon === "" ? DASH : tower.frameWeapon
							} · target · ${
								tower.frameMode === "" ? tower.targetMode : tower.frameMode
							}`,
				],
			),
		],
	);

const feedPanel = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.section(
		[h.Class("inspector-feed"), h.Attribute("aria-label", "latest feed")],
		[
			h.button(
				[
					h.Class("records-head"),
					h.OnClick(Message.Navigated({ screen: "feed" })),
				],
				["feed · latest"],
			),
			feedRowsView(model, h, 8, false, "feed-rows-inspector"),
		],
	);

export const inspectorScreenView = (
	model: Model,
	h: HtmlBuilder<Message>,
): Html => {
	const selectedId = Option.isSome(model.selectedTower)
		? model.selectedTower.value
		: null;
	const tower =
		selectedId === null
			? null
			: (model.hud.roster.find((entry) => entry.id === selectedId) ?? null);
	return h.section(
		[h.Class("inspector-screen")],
		[
			stripView(model, h),
			h.div(
				[h.Class("inspector-body board-down:inspector-body-mobile")],
				[
					h.aside(
						[h.Class("inspector-left")],
						[rosterPanel(model, h), energyPanel(model, h)],
					),
					h.section(
						[h.Class("inspector-center board-down:inspector-center-mobile")],
						[
							h.div(
								[h.Class("inspector-canvas-head")],
								[
									tower === null
										? "no tower selected"
										: `tower ${tower.id} — program ${tower.program}`,
								],
							),
							h.keyed("div")(
								`canvas-${tower?.id ?? "none"}`,
								[
									h.Class("canvas-host"),
									h.Attribute("id", "inspector-canvas"),
									h.Attribute("aria-label", "read-only program canvas"),
									h.OnMount(
										InspectorCanvasMount({ towerId: tower?.id ?? null }),
									),
								],
								[],
							),
							ledger(h, tower),
							liveBranch(h, tower),
						],
					),
					h.aside([h.Class("inspector-right")], [feedPanel(model, h)]),
				],
			),
		],
	);
};
