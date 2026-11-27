// The playground's downward channel, modelled on the app's editor channel:
// Foldkit props are captured at mount, so controls send Commands that land in
// the live editor's receiver. The element id names exactly one mount.

import { Effect, Schema } from "effect";
import { Command } from "foldkit";
import {
	IssueRow,
	type IssueRow as IssueRowType,
	Message,
	RailKind,
} from "./message";

export const EDITOR_SURFACE_ID = "editor-playground-surface";

export type PlaygroundCommand =
	| {
			readonly tag: "status";
			readonly kind: typeof RailKind.Type;
			readonly issues: ReadonlyArray<IssueRowType>;
	  }
	| { readonly tag: "loadExample"; readonly name: string }
	| { readonly tag: "loadLibrary"; readonly name: string }
	| { readonly tag: "add"; readonly typeKey: string }
	| { readonly tag: "clear" }
	| { readonly tag: "save"; readonly name: string }
	| { readonly tag: "forget"; readonly name: string }
	| { readonly tag: "charge"; readonly charge: number }
	| { readonly tag: "highlight"; readonly nodeId: string | null };

const receivers = new WeakMap<Element, (command: PlaygroundCommand) => void>();

export const bindPlaygroundChannel = (
	element: Element,
	receive: (command: PlaygroundCommand) => void,
): (() => void) => {
	receivers.set(element, receive);
	return () => {
		if (receivers.get(element) === receive) receivers.delete(element);
	};
};

const dispatch = (command: PlaygroundCommand): void => {
	const element = document.getElementById(EDITOR_SURFACE_ID);
	if (element === null) return;
	receivers.get(element)?.(command);
};

const complete = () => Message.CompletedEditorAction();

export const PlaygroundEditorStatus = Command.define("PlaygroundEditorStatus", {
	args: { kind: RailKind, issues: Schema.Array(IssueRow) },
	messages: [Message.CompletedEditorAction],
	execute: ({ kind, issues }) =>
		Effect.sync(() => {
			dispatch({ tag: "status", kind, issues });
			return complete();
		}),
});

export const PlaygroundEditorLoad = Command.define("PlaygroundEditorLoad", {
	args: {
		sourceTag: Schema.Literals(["example", "library"]),
		name: Schema.String,
	},
	messages: [Message.CompletedEditorAction],
	execute: ({ sourceTag, name }) =>
		Effect.sync(() => {
			dispatch(
				sourceTag === "example"
					? { tag: "loadExample", name }
					: { tag: "loadLibrary", name },
			);
			return complete();
		}),
});

export const PlaygroundEditorAdd = Command.define("PlaygroundEditorAdd", {
	args: { typeKey: Schema.String },
	messages: [Message.CompletedEditorAction],
	execute: ({ typeKey }) =>
		Effect.sync(() => {
			dispatch({ tag: "add", typeKey });
			return complete();
		}),
});

export const PlaygroundEditorClear = Command.define("PlaygroundEditorClear", {
	messages: [Message.CompletedEditorAction],
	execute: Effect.sync(() => {
		dispatch({ tag: "clear" });
		return complete();
	}),
});

export const PlaygroundEditorSave = Command.define("PlaygroundEditorSave", {
	args: { name: Schema.String },
	messages: [Message.CompletedEditorAction],
	execute: ({ name }) =>
		Effect.sync(() => {
			dispatch({ tag: "save", name });
			return complete();
		}),
});

export const PlaygroundEditorForget = Command.define("PlaygroundEditorForget", {
	args: { name: Schema.String },
	messages: [Message.CompletedEditorAction],
	execute: ({ name }) =>
		Effect.sync(() => {
			dispatch({ tag: "forget", name });
			return complete();
		}),
});

export const PlaygroundEditorCharge = Command.define("PlaygroundEditorCharge", {
	args: { charge: Schema.Number },
	messages: [Message.CompletedEditorAction],
	execute: ({ charge }) =>
		Effect.sync(() => {
			dispatch({ tag: "charge", charge });
			return complete();
		}),
});

export const PlaygroundEditorHighlight = Command.define(
	"PlaygroundEditorHighlight",
	{
		args: { nodeId: Schema.NullOr(Schema.String) },
		messages: [Message.CompletedEditorAction],
		execute: ({ nodeId }) =>
			Effect.sync(() => {
				dispatch({ tag: "highlight", nodeId });
				return complete();
			}),
	},
);
