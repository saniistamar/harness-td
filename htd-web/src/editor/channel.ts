// The editor's downward channel (008 P9.3, R7): foldkit props are captured
// at mount and never refreshed, so everything the shell tells the editor
// process rides a Command dispatched to the editor's element into the queue
// the mount's stream consumes — the same shape the arena's arm/cleared pair
// built. The channel is the queue: the mount binds a receiver for its
// element at acquire and unbinds at release; the commands locate the
// element and hand the command over. An unmounted editor swallows the
// command — the model's push state stays the shell's truth.
//
// What the shell may tell the editor: the W4 status (the editor's own
// idle/danger/issues-from-validation states stay editor-local — W5's
// validation never leaves the editor), an explicit program load (examples,
// library — the mount owns both sources), a palette add, the W18 clear, a
// library save, and a library removal. The highlighted node and the move
// charge ride no channel at all: the mount samples them from the shared
// game database at the D7 cadence, the same read-only discipline the arena
// frame loop uses (R8: only the handlers write).

import { Effect, Schema } from "effect";
import { Command } from "foldkit";

import { Message } from "../message";

/** The W4 status kinds the editor's rail renders — the mount's own
 *  StatusKind, mirrored for the channel payload. */
export type EditorStatusKind =
	| "idle"
	| "issues"
	| "pending"
	| "pushed"
	| "danger";

/** One status-line issue: the editor's Issue shape for the wire. */
export const EditorIssueRow = Schema.Struct({
	code: Schema.String,
	message: Schema.String,
	nodeId: Schema.NullOr(Schema.String),
});
export type EditorIssueRow = typeof EditorIssueRow.Type;

/** What the shell can tell the editor process. */
export type EditorCommand =
	| {
			readonly tag: "status";
			readonly kind: EditorStatusKind;
			readonly issues: ReadonlyArray<EditorIssueRow>;
	  }
	| {
			readonly tag: "load";
			readonly source:
				| { readonly tag: "example"; readonly name: string }
				| { readonly tag: "library"; readonly name: string };
	  }
	| { readonly tag: "add"; readonly typeKey: string }
	| { readonly tag: "clear" }
	| { readonly tag: "save"; readonly name: string }
	| { readonly tag: "forget"; readonly name: string };

/** The editor mount point — the element the editor mount owns. The id is
 *  the R7 named-target discipline the two arena mounts already obey: the
 *  dispatch addresses one named element, never a class-wide selector. */
export const EDITOR_SURFACE_ID = "editor-surface";

/** The queue the mount's stream consumes, keyed by the element it owns. */
const receivers = new WeakMap<Element, (command: EditorCommand) => void>();

/** Bind the element's receiver; the returned unbind runs at release, so a
 *  dead mount never receives a younger command. */
export const bindEditorChannel = (
	element: Element,
	receive: (command: EditorCommand) => void,
): (() => void) => {
	receivers.set(element, receive);
	return () => {
		if (receivers.get(element) === receive) receivers.delete(element);
	};
};

/** The Command side: dispatch to the element into its queue. No element,
 *  no queue — the dispatch is a no-op and the completion still lands. */
const dispatch = (command: EditorCommand): void => {
	const element = document.getElementById(EDITOR_SURFACE_ID);
	if (element === null) return;
	receivers.get(element)?.(command);
};

/** The W4 status hand-off: pending/pushed/refused/failed ride from the
 *  shell; idle/danger/issues-from-validation stay editor-local. */
export const EditorStatus = Command.define("EditorStatus", {
	args: {
		kind: Schema.Literals(["idle", "issues", "pending", "pushed", "danger"]),
		issues: Schema.Array(EditorIssueRow),
	},
	messages: [Message.CompletedEditorStatus],
	execute: ({ kind, issues }) =>
		Effect.sync(() => {
			dispatch({ tag: "status", kind, issues });
			return Message.CompletedEditorStatus();
		}),
});

/** An explicit program load from a source the mount owns: a shipped
 *  example or a saved library entry (a stale entry refuses inside the
 *  editor — the library's discipline carries unchanged). */
export const EditorLoad = Command.define("EditorLoad", {
	args: {
		sourceTag: Schema.Literals(["example", "library"]),
		name: Schema.String,
	},
	messages: [Message.CompletedEditorLoad],
	execute: ({ sourceTag, name }) =>
		Effect.sync(() => {
			dispatch({
				tag: "load",
				source: { tag: sourceTag, name },
			});
			return Message.CompletedEditorLoad();
		}),
});

/** A palette add: the shelf spawns a node into the editor's draft. */
export const EditorAddNode = Command.define("EditorAddNode", {
	args: { typeKey: Schema.String },
	messages: [Message.CompletedEditorAdd],
	execute: ({ typeKey }) =>
		Effect.sync(() => {
			dispatch({ tag: "add", typeKey });
			return Message.CompletedEditorAdd();
		}),
});

/** W18: the clear idiom — the editor arms its red danger state; the push
 *  that commits the disarm is the author's next edit. */
export const EditorClearProgram = Command.define("EditorClearProgram", {
	messages: [Message.CompletedEditorClear],
	execute: Effect.sync(() => {
		dispatch({ tag: "clear" });
		return Message.CompletedEditorClear();
	}),
});

/** A library save: the mount persists its own draft under the name. */
export const EditorSave = Command.define("EditorSave", {
	args: { name: Schema.String },
	messages: [Message.CompletedEditorSave],
	execute: ({ name }) =>
		Effect.sync(() => {
			dispatch({ tag: "save", name });
			return Message.CompletedEditorSave();
		}),
});

/** A library removal: the mount forgets the entry and mirrors the list. */
export const EditorForget = Command.define("EditorForget", {
	args: { name: Schema.String },
	messages: [Message.CompletedEditorForget],
	execute: ({ name }) =>
		Effect.sync(() => {
			dispatch({ tag: "forget", name });
			return Message.CompletedEditorForget();
		}),
});
