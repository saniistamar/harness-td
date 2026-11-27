// The workspace (008 P9.4, the P9.1 council's ruled layout): the Board
// opened up — full window, one ground (cabinet), four zones. Top rail —
// the compact Board strip, seats unchanged, with the gate's second seat
// (one gate, two seats). Left column — the arena miniature at the Board's
// 344px width token (spatial memory: the arena never changes size across
// the gate), the arena rail beneath it. Center — the graph, maximum area,
// with the status rail on its bottom edge and the refusal toast anchored
// beside it. Right rail — the shelf: palette (flow, then value), examples,
// library. Mobile (≤900px) stacks one scrollable column in the same
// order: strip, miniature (short fixed band — the rings must read), arena
// rail, graph (flex 1), status, shelf.
//
// Pure in the model: the view reads, it never reaches into the editor
// process, the connection, or the store. The editor mount owns the draft
// (the model carries no program); the miniature is the arena's second
// mount with the compact profile (R15a: the stage arena unmounts while
// the workspace is open — this view replaces the stage+board face).

import { Array as Arr, Option } from "effect";
import type { Html, HtmlBuilder } from "foldkit/html";
import { MiniatureArenaMount } from "../arena/mounts";
import { EDITOR_SURFACE_ID } from "../editor/channel";
import { costBadge, DYNAMIC_COST_TITLE, moveChargeOf } from "../editor/cost";
import { EditorMount } from "../editor/mount";
import { EXAMPLES } from "../editor/programs";
import { isDecide, MOVE, NODE_TYPES } from "../editor/registry";
import type { Model } from "../main";
import { Message } from "../message";
import { inspectorView } from "./inspector";
import { BANNER_CELL_MAX_MINI, bannerView, toastView } from "./overlays";
import { stripView } from "./strip";

/** The arena rail's select and the shelf's selects share one voice. */
const selectClass = "rail-select";

/** One palette entry: label + the ruled price tag (the `~` grammar) + the
 * consult badge on the decide family + the live move charge on move —
 * the marker grammar on BOTH surfaces (the ruled asymmetry closure). */
const paletteEntry = (
	typeKey: string,
	label: string,
	charge: number,
	h: HtmlBuilder<Message>,
): Html => {
	const def = NODE_TYPES.find((t) => t.key === typeKey)!;
	const badge = costBadge(def, undefined, () => false);
	const badges: Array<Html> = [
		h.span(
			[
				h.Class("cost"),
				...(badge.dynamic
					? [
							h.Attribute("title", DYNAMIC_COST_TITLE),
							h.Attribute("aria-label", DYNAMIC_COST_TITLE),
						]
					: []),
			],
			[badge.text],
		),
	];
	if (isDecide(def.key)) {
		badges.push(
			h.span(
				[
					h.Class("cost consult"),
					h.Attribute("data-consult", ""),
					h.Attribute(
						"title",
						"may occupy the frame for the full oracle timeout; falls back when the oracle is degraded",
					),
				],
				["oracle"],
			),
		);
	}
	if (def.key === MOVE) {
		badges.push(
			h.span(
				[h.Class("cost move-charge"), h.Attribute("data-move-charge", "")],
				[`charge ${charge}`],
			),
		);
	}
	return h.button(
		[
			h.Class("editor-button"),
			h.OnClick(Message.RequestedAddNode({ typeKey })),
		],
		[label, ...badges],
	);
};

const paletteView = (charge: number, h: HtmlBuilder<Message>): Html =>
	h.div(
		[h.Class("palette"), h.Attribute("aria-label", "node palette")],
		[
			...(["flow", "value"] as const).flatMap((group) => [
				h.h3([h.Class("palette-head")], [group]),
				...Arr.map(
					Arr.filter(NODE_TYPES, (t) => t.group === group),
					(t) => paletteEntry(t.key, t.label, charge, h),
				),
			]),
		],
	);

/** The arena rail: the controls that aim at the world, seated under the
 * miniature (the ruled layout). */
const arenaRail = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.div(
		[h.Class("arena-rail"), h.Attribute("aria-label", "world controls")],
		[
			h.select(
				[
					h.Class(selectClass),
					h.Attribute("aria-label", "module select"),
					h.OnChange((value) =>
						Message.SelectedModule({ id: Number.parseInt(value, 10) }),
					),
				],
				Arr.map(model.hud.roster, (entry) =>
					h.option(
						[
							h.Attribute("value", String(entry.id)),
							...(Option.isSome(model.selectedModule) &&
							model.selectedModule.value === entry.id
								? [h.Attribute("selected", "")]
								: []),
						],
						[`module ${entry.id}${entry.program === "idle" ? " (idle)" : ""}`],
					),
				),
			),
			h.button(
				[
					h.Class("editor-button"),
					h.OnClick(Message.RequestedPlace({ mode: "click" })),
				],
				["place at click"],
			),
			h.span(
				[h.Class("place-hint"), h.Attribute("role", "status")],
				[
					model.placing
						? "click the ring to place — click the button to cancel"
						: "",
				],
			),
			h.button(
				[
					h.Class("editor-button"),
					h.OnClick(Message.RequestedPlace({ mode: "auto" })),
				],
				["place auto"],
			),
			h.button(
				[h.Class("editor-button"), h.OnClick(Message.RequestedRemove())],
				["remove module"],
			),
			h.button(
				[h.Class("editor-button"), h.OnClick(Message.RequestedReset())],
				["reset world"],
			),
		],
	);

/** The examples select: the shipped ladder, naive first, flagship last.
 * The select is keyed by the pick counter, so loading one resets it to the
 * placeholder (the old app's idiom, carried). */
const examplesView = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.keyed("select")(
		`examples-${model.examplesPick}`,
		[
			h.Class(selectClass),
			h.Attribute("aria-label", "example programs"),
			h.OnChange((value) => Message.SelectedExample({ name: value })),
		],
		[
			h.option([h.Attribute("value", "")], ["example: load one…"]),
			...Arr.map(Object.keys(EXAMPLES), (name) =>
				h.option([h.Attribute("value", name)], [`example: ${name}`]),
			),
		],
	);

/** The shelf: palette, examples, library — the ruled order, by use
 * frequency. */
const shelfView = (
	model: Model,
	charge: number,
	h: HtmlBuilder<Message>,
): Html =>
	h.div(
		[h.Class("shelf"), h.Attribute("aria-label", "editing shelf")],
		[
			paletteView(charge, h),
			h.div([h.Class("shelf-row")], [examplesView(model, h)]),
			h.div(
				[h.Class("shelf-row")],
				[
					h.input([
						h.Class("field-input lib-name"),
						h.Attribute("type", "text"),
						h.Attribute("placeholder", "program name"),
						h.Attribute("aria-label", "program name"),
						h.Attribute("value", model.saveName),
						h.OnInput((value) => Message.SaveNameChanged({ name: value })),
					]),
					h.button(
						[
							h.Class("editor-button"),
							h.OnClick(Message.RequestedSave({ name: model.saveName })),
						],
						["save"],
					),
					h.button(
						[
							h.Class("editor-button"),
							h.OnClick(Message.RequestedClearProgram()),
						],
						["clear program"],
					),
				],
			),
			h.div(
				[h.Class("library"), h.Attribute("aria-label", "saved programs")],
				model.library.length === 0
					? [h.span([h.Class("shelf-empty")], ["no saved programs"])]
					: Arr.map(model.library, (entry) =>
							h.div(
								[h.Class("library-row")],
								[
									h.button(
										[
											h.Class("editor-button"),
											h.Attribute(
												"title",
												`saved ${new Date(entry.savedAt).toLocaleTimeString()}`,
											),
											h.OnClick(
												Message.RequestedLibraryLoad({ name: entry.name }),
											),
										],
										[entry.name],
									),
									h.button(
										[
											h.Class("lib-delete"),
											h.Attribute("title", "delete"),
											h.Attribute("aria-label", `delete ${entry.name}`),
											h.OnClick(
												Message.RequestedLibraryRemove({ name: entry.name }),
											),
										],
										["×"],
									),
								],
							),
						),
			),
		],
	);

export const workspaceView = (model: Model, h: HtmlBuilder<Message>): Html => {
	const charge = moveChargeOf(model.hud.wave);
	const moduleId = Option.isSome(model.selectedModule)
		? model.selectedModule.value
		: null;
	// The graph header plate names the module the bench edits (the dressed
	// bench: the first frame shows whose program it is and whether it runs).
	const selected =
		moduleId !== null
			? Arr.findFirst(model.hud.roster, (entry) => entry.id === moduleId)
			: Option.none();
	const benchLine = Option.isSome(selected)
		? `module ${selected.value.id} — program ${selected.value.program}`
		: "no module to program yet";
	return h.keyed("div")(
		"play",
		[h.Class("workspace board-down:workspace-stacked")],
		[
			// The top rail: the strip, seats unchanged, with the gate's second
			// seat at its right end.
			stripView(model, h),
			// The left column: the miniature at the Board's width token, the
			// arena rail beneath it. The banner cascade fires over the
			// miniature — one cascade builder, two stages (the swap line is
			// the workspace's payoff).
			h.div(
				[h.Class("mini-col board-down:mini-col-stacked")],
				[
					h.div(
						[h.Class("mini-frame board-down:mini-band")],
						[
							...(Option.isSome(model.banner)
								? [bannerView(model.banner.value, h, BANNER_CELL_MAX_MINI)]
								: []),
							h.div(
								[
									h.Key("arena-mini"),
									h.Class("arena-mount"),
									h.Attribute("id", "arena-mini"),
									h.Attribute("aria-label", "arena miniature"),
									h.OnMount(MiniatureArenaMount()),
								],
								[],
							),
						],
					),
					arenaRail(model, h),
					// The inspector (019 P6.5): the bench surface reads the
					// shared pool and the module target modes — no steering.
					inspectorView(model, h),
				],
			),
			// The center: the graph (the editor mount owns its draft; the
			// keyed element swaps only on a coarse module swap — R7), the
			// status rail rides the editor's own bottom edge, and the refusal
			// toast anchors beside it.
			h.div(
				[h.Class("graph-zone board-down:graph-zone-stacked")],
				[
					h.div([h.Class("bench-line")], [benchLine]),
					h.div(
						[
							h.Key(`editor-${moduleId ?? "none"}`),
							h.Class("editor-area"),
							h.Attribute("id", EDITOR_SURFACE_ID),
							h.Attribute("aria-label", "program editor"),
							h.OnMount(EditorMount({ moduleId })),
						],
						[],
					),
					...(Option.isSome(model.toast)
						? [toastView(model.toast.value, h)]
						: []),
				],
			),
			// The right rail: palette → examples → library.
			shelfView(model, charge, h),
		],
	);
};
