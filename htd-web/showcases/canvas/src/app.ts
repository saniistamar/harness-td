// The canvas showcase (019 P8.2): one program, three crops — the board
// strip, the inspector's compact read, the full canvas — every crop the
// shared canvas lib's read-only rendering of the editor core's grammar.
// Read-only: no draft, no library, no push, and never an arena (014 D6).

import { Schema } from "effect";
import type { Runtime, Update } from "foldkit";
import type { Document, Html, HtmlBuilder } from "foldkit/html";
import { EXAMPLES } from "../../../src/editor/programs";
import { Message, type Message as MessageType } from "./message";
import { CanvasMount } from "./mount";

export const Model = Schema.Struct({
	error: Schema.NullOr(Schema.String),
});
export type Model = typeof Model.Type;

/** The one program the gallery reads. */
const PROGRAM = EXAMPLES.mixed ?? EXAMPLES.sweeper ?? EXAMPLES.spinner!;

export const init: Runtime.ApplicationInit<Model, MessageType> = () => ({
	model: { error: null },
});

export const update = (
	model: Model,
	message: MessageType,
): Update.Return<Model, MessageType> =>
	Message.match<Update.Return<Model, MessageType>>(message, {
		CompletedCanvas: () => ({ model }),
		CanvasDied: ({ reason }) => ({ model: { error: reason } }),
	});

interface Crop {
	readonly id: string;
	readonly label: string;
	readonly note: string;
}
const CROPS: ReadonlyArray<Crop> = [
	{ id: "strip", label: "board strip", note: "the live node at board size" },
	{ id: "inspector", label: "inspector", note: "ports · compact details" },
	{ id: "canvas", label: "canvas", note: "ports · energy · weapon input" },
];

const cropView = (
	crop: Crop,
	model: Model,
	h: HtmlBuilder<MessageType>,
): Html =>
	h.div(
		[h.Class("cv-crop"), h.Attribute("data-crop", crop.id)],
		[
			h.div(
				[h.Class("cv-crop-head")],
				[
					h.span([h.Class("cv-crop-label")], [crop.label]),
					h.span([h.Class("cv-crop-note")], [crop.note]),
				],
			),
			// The read-only mount: the shared canvas lib renders the program.
			h.div(
				[
					h.Key(`canvas-${crop.id}`),
					h.Class(crop.id === "strip" ? "cv-host cv-host-strip" : "cv-host"),
					h.OnMount(CanvasMount(crop.id, PROGRAM)()),
				],
				[],
			),
			model.error === null
				? h.empty
				: h.div([h.Class("cv-error")], [model.error]),
		],
	);

export const view = (model: Model, h: HtmlBuilder<MessageType>): Document => ({
	title: "harness-td — canvas showcase (dev)",
	body: h.main(
		[h.Class("cv-shell")],
		[
			h.header(
				[h.Class("cv-head")],
				[
					h.div(
						[h.Class("cv-headline")],
						[
							h.span([h.Class("cv-brand")], ["harness-td"]),
							h.span([h.Class("cv-slash")], ["/"]),
							h.h1([h.Class("cv-title")], ["canvas showcase"]),
						],
					),
					h.div(
						[h.Class("cv-meta")],
						[
							h.span([h.Class("cv-badge")], ["dev only"]),
							h.span([h.Class("cv-badge")], ["read-only"]),
							h.span(
								[h.Class("cv-badge cv-badge-quiet")],
								["no arena · no write path"],
							),
							h.span([h.Class("cv-badge")], ["one program · three crops"]),
						],
					),
				],
			),
			h.section(
				[h.Class("cv-main")],
				CROPS.map((crop) => cropView(crop, model, h)),
			),
		],
	),
});
