// The playground shell: a small Foldkit model around the real editor process.
// The model carries only what the bench and shelf draw — the draft is
// reported upward after the editor validation, the library is names and
// stamps, and the rail is a mirror of the editor's own status.

import { Schema } from "effect";
import type { Runtime, Update } from "foldkit";
import type { Document, Html, HtmlBuilder } from "foldkit/html";
import {
	costBadge,
	DYNAMIC_COST_TITLE,
	moveChargeOf,
} from "../../src/editor/cost";
import { EXAMPLES } from "../../src/editor/programs";
import { isDecide, MOVE, NODE_TYPES } from "../../src/editor/registry";
import type { ProgramJson } from "../../src/editor/types";
import {
	EDITOR_SURFACE_ID,
	PlaygroundEditorAdd,
	PlaygroundEditorCharge,
	PlaygroundEditorClear,
	PlaygroundEditorForget,
	PlaygroundEditorHighlight,
	PlaygroundEditorLoad,
	PlaygroundEditorSave,
	PlaygroundEditorStatus,
} from "./commands";
import {
	IssueRow,
	type IssueRow as IssueRowType,
	LibraryRow,
	Message,
	RailKind,
} from "./message";
import { EditorPlaygroundMount } from "./mount";

type Rail = typeof RailKind.Type;

export const Model = Schema.Struct({
	programJson: Schema.String,
	issues: Schema.Array(IssueRow),
	nodeIds: Schema.Array(Schema.String),
	library: Schema.Array(LibraryRow),
	saveName: Schema.String,
	examplesPick: Schema.Number,
	wave: Schema.Number,
	highlight: Schema.NullOr(Schema.String),
	rail: RailKind,
	error: Schema.NullOr(Schema.String),
});
export type Model = typeof Model.Type;

export const init: Runtime.ApplicationInit<Model, Message> = () => ({
	model: {
		programJson: "",
		issues: [],
		nodeIds: [],
		library: [],
		saveName: "",
		examplesPick: 0,
		wave: 1,
		highlight: null,
		rail: "idle",
		error: null,
	},
});

const nodeIdsOf = (raw: string): string[] => {
	try {
		// The editor produced this JSON from its own ProgramJson; parse it at
		// the boundary and keep the optional fields honest.
		const parsed = JSON.parse(raw) as Partial<ProgramJson>;
		if (!Array.isArray(parsed.nodes)) return [];
		return parsed.nodes.flatMap((node) =>
			typeof node.id === "string" ? [node.id] : [],
		);
	} catch {
		return [];
	}
};

type DraftStats = { nodes: number; edges: number; bytes: number };

const draftStats = (raw: string): DraftStats => {
	let nodes = 0;
	let edges = 0;
	try {
		const parsed = JSON.parse(raw) as Partial<ProgramJson>;
		if (Array.isArray(parsed.nodes)) nodes = parsed.nodes.length;
		if (Array.isArray(parsed.edges)) edges = parsed.edges.length;
	} catch {
		// The editor always reports JSON; an empty draft reads zero until the
		// next report.
	}
	return { nodes, edges, bytes: new TextEncoder().encode(raw).length };
};

const clampWave = (wave: number): number =>
	Number.isFinite(wave) ? Math.min(30, Math.max(0, Math.trunc(wave))) : 1;

const demoRefusal: IssueRowType = {
	code: "E_DEMO",
	message: "mock refusal — the server would name the load here",
	nodeId: null,
};

export const update = (model: Model, message: Message) =>
	Message.match<Update.Return<Model, Message>>(message, {
		DraftChanged: ({ programJson, issues }) => {
			const nodeIds = nodeIdsOf(programJson);
			const keep =
				model.highlight !== null && nodeIds.includes(model.highlight)
					? model.highlight
					: null;
			return {
				model: {
					...model,
					programJson,
					issues,
					nodeIds,
					highlight: keep,
					error: null,
				},
				commands:
					keep === model.highlight
						? []
						: [PlaygroundEditorHighlight({ nodeId: null })],
			};
		},
		LibraryChanged: ({ entries }) => ({
			model: { ...model, library: entries },
		}),
		RailChanged: ({ kind }) => ({
			model: { ...model, rail: kind },
		}),
		EditorDied: ({ reason }) => ({
			model: { ...model, error: reason },
		}),
		SaveNameChanged: ({ name }) => ({
			model: { ...model, saveName: name },
		}),
		SelectedExample: ({ name }) =>
			name === ""
				? { model }
				: {
						model: { ...model, examplesPick: model.examplesPick + 1 },
						commands: [PlaygroundEditorLoad({ sourceTag: "example", name })],
					},
		RequestedLibraryLoad: ({ name }) => ({
			model,
			commands: [PlaygroundEditorLoad({ sourceTag: "library", name })],
		}),
		RequestedLibraryRemove: ({ name }) => ({
			model,
			commands: [PlaygroundEditorForget({ name })],
		}),
		RequestedSave: () => ({
			model,
			commands:
				model.saveName.trim() === ""
					? []
					: [PlaygroundEditorSave({ name: model.saveName })],
		}),
		RequestedAddNode: ({ typeKey }) => ({
			model,
			commands: [PlaygroundEditorAdd({ typeKey })],
		}),
		RequestedClear: () => ({
			model,
			commands: [PlaygroundEditorClear()],
		}),
		WaveChanged: ({ wave }) => {
			const next = clampWave(wave);
			return {
				model: { ...model, wave: next },
				commands:
					next === model.wave
						? []
						: [PlaygroundEditorCharge({ charge: moveChargeOf(next) })],
			};
		},
		HighlightChanged: ({ nodeId }) => ({
			model: { ...model, highlight: nodeId },
			commands: [PlaygroundEditorHighlight({ nodeId })],
		}),
		RequestedStatus: ({ kind, issues }) => ({
			model,
			commands: [PlaygroundEditorStatus({ kind, issues })],
		}),
		CompletedEditorAction: () => ({ model }),
	});

const badgeView = (
	def: (typeof NODE_TYPES)[number],
	wave: number,
	h: HtmlBuilder<Message>,
): Array<Html> => {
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
						"may occupy the frame for the full oracle timeout",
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
				[`charge ${moveChargeOf(wave)}`],
			),
		);
	}
	return badges;
};

const paletteEntry = (
	typeKey: string,
	wave: number,
	h: HtmlBuilder<Message>,
): Html => {
	const def = NODE_TYPES.find((t) => t.key === typeKey);
	if (!def) return h.empty;
	return h.button(
		[
			h.Class("editor-button pg-palette-entry"),
			h.OnClick(Message.RequestedAddNode({ typeKey })),
		],
		[def.label, ...badgeView(def, wave, h)],
	);
};

const paletteView = (wave: number, h: HtmlBuilder<Message>): Html =>
	h.div(
		[h.Class("palette")],
		[
			...(["flow", "value"] as const).flatMap((group) => [
				h.h3([h.Class("palette-head")], [group]),
				...NODE_TYPES.filter((t) => t.group === group).map((t) =>
					paletteEntry(t.key, wave, h),
				),
			]),
		],
	);

const examplesView = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.keyed("select")(
		`editor-example-${model.examplesPick}`,
		[
			h.Class("rail-select pg-select"),
			h.Attribute("aria-label", "example programs"),
			h.OnChange((value) => Message.SelectedExample({ name: value })),
		],
		[
			h.option([h.Attribute("value", "")], ["load an example…"]),
			...Object.keys(EXAMPLES).map((name) =>
				h.option([h.Attribute("value", name)], [name]),
			),
		],
	);

const libraryView = (model: Model, h: HtmlBuilder<Message>): Html =>
	model.library.length === 0
		? h.span([h.Class("shelf-empty")], ["no saved programs"])
		: h.div(
				[h.Class("library")],
				model.library.map((entry) =>
					h.div(
						[h.Class("library-row")],
						[
							h.button(
								[
									h.Class("editor-button pg-library-load"),
									h.Attribute(
										"title",
										`saved ${new Date(entry.savedAt).toLocaleTimeString()}`,
									),
									h.OnClick(Message.RequestedLibraryLoad({ name: entry.name })),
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
			);

const statusButton = (
	label: string,
	kind: Rail,
	issues: Array<IssueRowType>,
	model: Model,
	h: HtmlBuilder<Message>,
): Html =>
	h.button(
		[
			h.Class("editor-button pg-status-button"),
			...(model.rail === kind ? [h.Attribute("data-active", "")] : []),
			h.OnClick(Message.RequestedStatus({ kind, issues })),
		],
		[label],
	);

const benchView = (
	model: Model,
	stats: DraftStats,
	h: HtmlBuilder<Message>,
): Html => {
	return h.aside(
		[h.Class("pg-bench"), h.Attribute("aria-label", "editor bench")],
		[
			h.section(
				[h.Class("pg-section")],
				[
					h.h2([h.Class("pg-h")], ["live props"]),
					h.div(
						[h.Class("pg-field")],
						[
							h.label(
								[h.Class("pg-label"), h.Attribute("for", "pg-wave")],
								["wave"],
							),
							h.select(
								[
									h.Attribute("id", "pg-wave"),
									h.Class("rail-select pg-wave"),
									h.Attribute("aria-label", "wave"),
									h.OnChange((value) =>
										Message.WaveChanged({ wave: Number(value) }),
									),
								],
								Array.from({ length: 31 }, (_, wave) =>
									h.option(
										[
											h.Attribute("value", String(wave)),
											...(wave === model.wave
												? [h.Attribute("selected", "")]
												: []),
										],
										[String(wave)],
									),
								),
							),
							h.span(
								[h.Class("pg-note")],
								[`move charge ${moveChargeOf(model.wave)}`],
							),
						],
					),
					h.div(
						[h.Class("pg-field")],
						[
							h.label(
								[h.Class("pg-label"), h.Attribute("for", "pg-highlight")],
								["executing node"],
							),
							h.select(
								[
									h.Attribute("id", "pg-highlight"),
									h.Class("rail-select pg-select"),
									h.Attribute("aria-label", "executing node"),
									h.OnChange((value) =>
										Message.HighlightChanged({
											nodeId: value === "" ? null : value,
										}),
									),
								],
								[
									h.option(
										[
											h.Attribute("value", ""),
											...(model.highlight === null
												? [h.Attribute("selected", "")]
												: []),
										],
										["none"],
									),
									...model.nodeIds.map((id) =>
										h.option(
											[
												h.Attribute("value", id),
												...(model.highlight === id
													? [h.Attribute("selected", "")]
													: []),
											],
											[id],
										),
									),
								],
							),
						],
					),
				],
			),
			h.section(
				[h.Class("pg-section")],
				[
					h.h2([h.Class("pg-h")], ["rail"]),
					h.div(
						[h.Class("pg-statuses")],
						[
							statusButton("live", "pushed", [], model, h),
							statusButton("pending", "pending", [], model, h),
							statusButton("issues", "issues", [demoRefusal], model, h),
							statusButton("idle", "idle", [], model, h),
							statusButton("danger", "danger", [], model, h),
						],
					),
					h.p(
						[h.Class("pg-note")],
						[
							"The rail is the editor's own DOM. Edits land at pending; invalid drafts show their issues and block the calm buttons. Every state here is simulated — nothing is running.",
						],
					),
				],
			),
			h.section(
				[h.Class("pg-section")],
				[
					h.h2([h.Class("pg-h")], ["draft"]),
					h.div(
						[h.Class("pg-readout")],
						[
							h.span(
								[h.Class("pg-stat")],
								[
									`${stats.nodes} nodes · ${stats.edges} edges · ${stats.bytes} B`,
								],
							),
							model.issues.length === 0
								? h.span([h.Class("pg-ok")], ["no local issues"])
								: h.span(
										[h.Class("pg-issue-count")],
										[
											`${model.issues.length} local issue${model.issues.length === 1 ? "" : "s"}`,
										],
									),
						],
					),
					model.issues.length === 0
						? h.empty
						: h.div(
								[h.Class("pg-issues")],
								[
									...model.issues
										.slice(0, 4)
										.map((issue) =>
											h.div(
												[h.Class("pg-issue")],
												[
													h.span([h.Class("pg-code")], [issue.code]),
													h.span(
														[],
														[
															issue.nodeId === null
																? issue.message
																: `${issue.message} (${issue.nodeId})`,
														],
													),
												],
											),
										),
									...(model.issues.length > 4
										? [
												h.div(
													[h.Class("pg-issue")],
													[
														h.span([h.Class("pg-code")], ["…"]),
														h.span([], [`and ${model.issues.length - 4} more`]),
													],
												),
											]
										: []),
								],
							),
					h.details(
						[h.Class("pg-json-fold")],
						[
							h.summary([], ["draft JSON"]),
							h.pre(
								[h.Class("pg-json")],
								[model.programJson === "" ? "{}" : model.programJson],
							),
						],
					),
				],
			),
		],
	);
};

const graphView = (stats: DraftStats, h: HtmlBuilder<Message>): Html => {
	return h.section(
		[h.Class("pg-graph")],
		[
			h.div(
				[h.Class("pg-graph-head")],
				[
					h.span([h.Class("pg-graph-title")], ["module 01 — local draft"]),
					h.span(
						[h.Class("pg-stat")],
						[`${stats.nodes} nodes · ${stats.edges} edges · ${stats.bytes} B`],
					),
				],
			),
			h.div(
				[h.Class("pg-editor-host")],
				[
					h.div(
						[
							h.Key("editor"),
							h.Class("pg-editor"),
							h.Attribute("id", EDITOR_SURFACE_ID),
							h.OnMount(EditorPlaygroundMount()),
						],
						[],
					),
				],
			),
		],
	);
};

const shelfView = (model: Model, h: HtmlBuilder<Message>): Html =>
	h.aside(
		[h.Class("pg-shelf"), h.Attribute("aria-label", "editor shelf")],
		[
			h.section(
				[h.Class("pg-section")],
				[h.h2([h.Class("pg-h")], ["nodes"]), paletteView(model.wave, h)],
			),
			h.section(
				[h.Class("pg-section")],
				[h.h2([h.Class("pg-h")], ["examples"]), examplesView(model, h)],
			),
			h.section(
				[h.Class("pg-section")],
				[
					h.h2([h.Class("pg-h")], ["library"]),
					h.div(
						[h.Class("pg-save-row")],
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
									...(model.saveName.trim() === ""
										? [h.Attribute("disabled", "")]
										: []),
									h.OnClick(Message.RequestedSave({})),
								],
								["save"],
							),
							h.button(
								[
									h.Class("editor-button"),
									h.OnClick(Message.RequestedClear({})),
								],
								["clear program"],
							),
						],
					),
					libraryView(model, h),
				],
			),
		],
	);

export const view = (model: Model, h: HtmlBuilder<Message>): Document => {
	const stats = draftStats(model.programJson);
	return {
		title: "harness-td — editor playground",
		body: h.main(
			[h.Class("pg-shell")],
			[
				h.header(
					[h.Class("pg-head")],
					[
						h.div(
							[h.Class("pg-headline")],
							[
								h.span([h.Class("pg-brand")], ["harness-td"]),
								h.span([h.Class("pg-slash")], ["/"]),
								h.h1([h.Class("pg-title")], ["editor playground"]),
							],
						),
						h.div(
							[h.Class("pg-meta")],
							[
								h.span([h.Class("pg-local")], ["local only"]),
								h.span([h.Class("pg-note")], ["same editor core · no server"]),
								model.error === null
									? h.empty
									: h.span([h.Class("pg-error")], [model.error]),
							],
						),
					],
				),
				h.section(
					[
						h.Class("pg-main"),
						...(model.error === null ? [] : [h.Attribute("inert", "")]),
					],
					[
						benchView(model, stats, h),
						graphView(stats, h),
						shelfView(model, h),
					],
				),
				h.footer(
					[h.Class("pg-foot")],
					[
						h.span([], ["editor: htd-web/src/editor"]),
						h.span([], ["rail: local simulation"]),
						h.span([], ["programs: shipped examples + localStorage"]),
					],
				),
			],
		),
	};
};
