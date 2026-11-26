import { Schema } from "effect";
import type { Runtime, Update } from "foldkit";
import type { Document, HtmlBuilder } from "foldkit/html";
import { defineMessageUnion } from "foldkit/message";
import { modifyFields } from "foldkit/struct";

// MODEL

export const Model = Schema.Struct({ count: Schema.Number });
export type Model = typeof Model.Type;

// MESSAGE

export const Message = defineMessageUnion({
	ClickedDecrement: {},
	ClickedIncrement: {},
	ClickedReset: {},
});
export type Message = typeof Message.Type;

// INIT

export const init: Runtime.ApplicationInit<Model, Message> = () => ({
	model: { count: 0 },
});

// UPDATE

export const update = (model: Model, message: Message) =>
	Message.match<Update.Return<Model, Message>>(message, {
		ClickedDecrement: () => ({
			model: modifyFields(model, { count: (count) => count - 1 }),
		}),
		ClickedIncrement: () => ({
			model: modifyFields(model, { count: (count) => count + 1 }),
		}),
		ClickedReset: () => ({ model: modifyFields(model, { count: () => 0 }) }),
	});

// VIEW

export const view = (model: Model, h: HtmlBuilder<Message>): Document => ({
	title: `Harness TD — Next (${model.count})`,
	body: h.div(
		[
			h.Class(
				"min-h-screen flex flex-col items-center justify-center gap-6 bg-neutral-950 text-neutral-100",
			),
		],
		[
			h.p(
				[h.Class("text-6xl font-bold tabular-nums")],
				[model.count.toString()],
			),
			h.div(
				[h.Class("flex gap-4")],
				[
					h.button(
						[h.Class(counterButton), h.OnClick(Message.ClickedDecrement())],
						["-"],
					),
					h.button(
						[h.Class(counterButton), h.OnClick(Message.ClickedReset())],
						["Reset"],
					),
					h.button(
						[h.Class(counterButton), h.OnClick(Message.ClickedIncrement())],
						["+"],
					),
				],
			),
		],
	),
});

const counterButton =
	"rounded bg-neutral-800 px-4 py-2 hover:bg-neutral-700 transition";
