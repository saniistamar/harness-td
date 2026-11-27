// The playground's one message union. The editor process owns the draft and
// the library; the model mirrors the render data and the rail's last state.
// There is no shell, connection, game database, or push path here.

import { Schema } from "effect";
import { defineMessageUnion } from "foldkit/message";

export const LibraryRow = Schema.Struct({
	name: Schema.String,
	savedAt: Schema.Number,
});
export type LibraryRow = typeof LibraryRow.Type;

/** One editor issue, flattened for the model: the editor's own `Issue` keeps
 *  `nodeId` optional; the schema carries null across the mount boundary. */
export const IssueRow = Schema.Struct({
	code: Schema.String,
	message: Schema.String,
	nodeId: Schema.NullOr(Schema.String),
});
export type IssueRow = typeof IssueRow.Type;

/** The five editor rail states (W4/W18): the same vocabulary the main app's
 *  channel carries. */
export const RailKind = Schema.Literals([
	"idle",
	"issues",
	"pending",
	"pushed",
	"danger",
]);
export type RailKind = typeof RailKind.Type;

export const Message = defineMessageUnion({
	// The mount's upward reports. DraftChanged arrives after a load, a clear,
	// or any edit; LibraryChanged after a save/remove and once at mount;
	// RailChanged whenever the editor's own status rail moves.
	DraftChanged: {
		programJson: Schema.String,
		issues: Schema.Array(IssueRow),
	},
	LibraryChanged: { entries: Schema.Array(LibraryRow) },
	RailChanged: { kind: RailKind },
	EditorDied: { reason: Schema.String },

	// The bench's controls.
	SaveNameChanged: { name: Schema.String },
	SelectedExample: { name: Schema.String },
	RequestedLibraryLoad: { name: Schema.String },
	RequestedLibraryRemove: { name: Schema.String },
	RequestedSave: {},
	RequestedAddNode: { typeKey: Schema.String },
	RequestedClear: {},
	WaveChanged: { wave: Schema.Number },
	HighlightChanged: { nodeId: Schema.NullOr(Schema.String) },
	RequestedStatus: { kind: RailKind, issues: Schema.Array(IssueRow) },

	// Every command reports completion; the editor DOM is the truth, not the
	// completion.
	CompletedEditorAction: {},
});
export type Message = typeof Message.Type;
