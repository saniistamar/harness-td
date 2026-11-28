// The inspector screen: the read-only canvas of the selected module, the
// roster, the shared energy pool, the ledger and the live branch. No
// palette, library, placement, removal or reset control exists here.

import { Array as Arr, Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import { InspectorCanvasMount } from "../canvas/mount";
import type { Model } from "../main";
import { Message } from "../message";
import { DASH } from "./board";
import { journalRowsView } from "./journal";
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
		[h.Class("inspector-modules"), h.Attribute("aria-label", "module roster")],
		[
			h.div([h.Class("inspector-head")], ["modules"]),
			...(model.hud.roster.length === 0
				? [h.span([h.Class("inspector-empty")], ["no modules yet"])]
				: model.hud.roster.map((entry) => {
						const selected =
							Option.isSome(model.selectedModule) &&
							model.selectedModule.value === entry.id;
						return h.button(
							[
								h.Class(
									[
										"inspector-module",
										selected ? "inspector-module-selected" : "",
									]
										.filter(Boolean)
										.join(" "),
								),
								h.Attribute("aria-pressed", String(selected)),
								h.OnClick(Message.SelectedModule({ id: entry.id })),
							],
							[
								h.span([h.Class("roster-id")], [`module ${entry.id}`]),
								h.span(
									[h.Class("roster-state-label")],
									[entry.program.toUpperCase()],
								),
								h.span([h.Class("inspector-draw")], [`${entry.draw}e`]),
								h.span(
									[
										h.Class(`module-mark mark-${entry.program}`),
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
	module: Model["hud"]["roster"][number] | null,
): Html => {
	return h.section(
		[h.Class("ledger"), h.Attribute("aria-label", "module ledger")],
		[
			h.div(
				[h.Class("ledger-head")],
				[
					h.span([], ["ledger"]),
					h.span(
						[],
						[
							module === null
								? "no module"
								: `module ${module.id} · ${module.program}`,
						],
					),
				],
			),
			h.div(
				[h.Class("ledger-grid board-down:ledger-grid-mobile")],
				[
					ledgerCell(h, "energy", module === null ? DASH : `${module.draw}e`),
					ledgerCell(
						h,
						"frame ticks",
						module === null || module.frameTicks === 0
							? DASH
							: String(module.frameTicks),
					),
					ledgerCell(
						h,
						"bytes used",
						module === null
							? DASH
							: `${module.bytes.toLocaleString()} / 65,536`,
					),
					ledgerCell(
						h,
						"diff vs running",
						module === null
							? DASH
							: module.pendingDraw === 0
								? "same"
								: module.pendingDraw === module.draw
									? "staged · same draw"
									: module.pendingDraw > module.draw
										? `staged +${module.pendingDraw - module.draw}e`
										: `staged −${module.draw - module.pendingDraw}e`,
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
	module: Model["hud"]["roster"][number] | null,
): Html =>
	h.section(
		[h.Class("live-branch"), h.Attribute("aria-label", "live branch")],
		[
			h.span([h.Class("live-branch-label")], ["live branch"]),
			h.span(
				[],
				[
					module === null
						? DASH
						: `node · ${module.currentNode === "" ? DASH : module.currentNode} · weapon · ${
								module.frameWeapon === "" ? DASH : module.frameWeapon
							} · target · ${
								module.frameMode === "" ? module.targetMode : module.frameMode
							}`,
				],
			),
		],
	);

const journalPanel = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.section(
		[h.Class("inspector-journal"), h.Attribute("aria-label", "latest journal")],
		[
			h.button(
				[
					h.Class("records-head"),
					h.OnClick(Message.Navigated({ screen: "journal" })),
				],
				["journal · latest"],
			),
			journalRowsView(model, h, 8, false, "journal-rows-inspector"),
		],
	);

export const inspectorScreenView = (
	model: Model,
	h: HtmlBuilder<Message>,
): Html => {
	const selectedId = Option.isSome(model.selectedModule)
		? model.selectedModule.value
		: null;
	const module =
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
									module === null
										? "no module selected"
										: `module ${module.id} — program ${module.program}`,
								],
							),
							h.keyed("div")(
								`canvas-${module?.id ?? "none"}`,
								[
									h.Class("canvas-host"),
									h.Attribute("id", "inspector-canvas"),
									h.Attribute("aria-label", "read-only program canvas"),
									h.OnMount(
										InspectorCanvasMount({ moduleId: module?.id ?? null }),
									),
								],
								[],
							),
							ledger(h, module),
							liveBranch(h, module),
						],
					),
					h.aside([h.Class("inspector-right")], [journalPanel(model, h)]),
				],
			),
		],
	);
};
