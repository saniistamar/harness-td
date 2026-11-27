// The playground's editor process. It owns the real `Editor` and the real
// localStorage-backed `Library`; nothing here reads a module row, a world row,
// or a connection. The mount exists so the Foldkit view can stay pure while
// the editor keeps its imperative DOM.

import { Effect, Queue, Stream } from "effect";
import { defineStream } from "foldkit/mount";
import { moveChargeOf } from "../../src/editor/cost";
import { Editor } from "../../src/editor/editor";
import { Library } from "../../src/editor/library";
import { EXAMPLES } from "../../src/editor/programs";
import type { Issue, ProgramJson } from "../../src/editor/types";
import { validate } from "../../src/editor/validate";
import { bindPlaygroundChannel, type PlaygroundCommand } from "./commands";
import { type IssueRow, Message, type RailKind } from "./message";

type EditorEmit =
	| ReturnType<typeof Message.DraftChanged>
	| ReturnType<typeof Message.LibraryChanged>
	| ReturnType<typeof Message.RailChanged>
	| ReturnType<typeof Message.HighlightChanged>
	| ReturnType<typeof Message.EditorDied>;

const toRow = (issue: Issue): IssueRow => ({
	code: issue.code,
	message: issue.message,
	nodeId: issue.nodeId ?? null,
});

const fromRow = (row: IssueRow): Issue => ({
	code: row.code,
	message: row.message,
	...(row.nodeId === null ? {} : { nodeId: row.nodeId }),
});

const libraryEntries = (library: Library) =>
	library
		.list()
		.flatMap((entry) =>
			typeof entry.savedAt === "number"
				? [{ name: entry.name, savedAt: entry.savedAt }]
				: [],
		);

const malformed = (message: string): Issue => ({
	code: "E_MALFORMED",
	message,
});

export const EditorPlaygroundMount = defineStream("EditorPlayground", {
	messages: [
		Message.DraftChanged,
		Message.LibraryChanged,
		Message.RailChanged,
		Message.HighlightChanged,
		Message.EditorDied,
	],
	execute: ({ element }) =>
		Stream.callback<EditorEmit>((queue) =>
			Effect.acquireRelease(
				Effect.sync(() => {
					let editor: Editor;
					let library: Library;
					try {
						editor = new Editor(element as HTMLElement);
						library = new Library();
					} catch (error) {
						const reason =
							error instanceof Error ? error.message : String(error);
						console.error("[editor-playground] setup failed", error);
						Queue.offerUnsafe(queue, Message.EditorDied({ reason }));
						return { cleanup: (): void => {} };
					}
					let died = false;
					// The last validation verdict, kept so the rail simulator
					// cannot calm the editor against a draft the editor flagged.
					let localIssues: Issue[] = [];

					const die = (error: unknown): void => {
						if (died) return;
						died = true;
						console.error("[editor-playground] the editor process died", error);
						Queue.offerUnsafe(
							queue,
							Message.EditorDied({
								reason: error instanceof Error ? error.message : String(error),
							}),
						);
					};

					const draft = (program: ProgramJson, issues: Issue[]): void => {
						Queue.offerUnsafe(
							queue,
							Message.DraftChanged({
								programJson: JSON.stringify(program),
								issues: issues.map(toRow),
							}),
						);
					};

					const rail = (kind: RailKind): void => {
						Queue.offerUnsafe(queue, Message.RailChanged({ kind }));
					};

					// Validation stays inside the editor, exactly as the main app
					// does. A valid edit parks the rail at "pending" (there is no
					// server here to answer); an invalid edit names its offenders.
					editor.onChange = (program) => {
						try {
							const raw = JSON.stringify(program);
							const issues = validate(program, raw);
							localIssues = issues;
							if (issues.length > 0) {
								editor.showStatus("issues", issues);
								draft(program, issues);
								rail("issues");
								return;
							}
							draft(program, []);
							rail("pending");
						} catch (error) {
							die(error);
						}
					};

					const unbind = bindPlaygroundChannel(
						element,
						(command: PlaygroundCommand) => {
							try {
								switch (command.tag) {
									case "status": {
										if (
											(command.kind === "pushed" ||
												command.kind === "pending") &&
											localIssues.length > 0
										) {
											editor.showStatus("issues", localIssues);
											rail("issues");
											break;
										}
										editor.showStatus(
											command.kind,
											command.issues.map(fromRow),
										);
										rail(command.kind);
										break;
									}
									case "loadExample": {
										if (command.name === "") break;
										const program = EXAMPLES[command.name];
										if (!program) {
											const issue = malformed(
												`example "${command.name}" is missing`,
											);
											editor.showStatus("issues", [issue]);
											rail("issues");
											break;
										}
										if (!editor.loadProgram(program)) {
											const issue = malformed(
												`example "${command.name}" has a bad shape — cleared`,
											);
											localIssues = [issue];
											editor.showStatus("issues", [issue]);
											draft(editor.getProgram(), [issue]);
											rail("issues");
										}
										Queue.offerUnsafe(
											queue,
											Message.HighlightChanged({ nodeId: null }),
										);
										break;
									}
									case "loadLibrary": {
										const result = library.load(command.name);
										if (result.stale) {
											const issue = malformed(
												`library program "${command.name}" has a stale version — refusing to load`,
											);
											editor.showStatus("issues", [issue]);
											rail("issues");
											break;
										}
										if (!result.entry) break;
										if (!editor.loadProgram(result.entry.program)) {
											const issue = malformed(
												`library program "${command.name}" has a bad shape — cleared`,
											);
											localIssues = [issue];
											editor.showStatus("issues", [issue]);
											draft(editor.getProgram(), [issue]);
											rail("issues");
										}
										Queue.offerUnsafe(
											queue,
											Message.HighlightChanged({ nodeId: null }),
										);
										break;
									}
									case "add": {
										editor.addNode(command.typeKey);
										break;
									}
									case "clear": {
										// W18: clear arms the red state until the next edit.
										editor.loadClear();
										localIssues = [];
										draft(editor.getProgram(), []);
										Queue.offerUnsafe(
											queue,
											Message.HighlightChanged({ nodeId: null }),
										);
										rail("danger");
										break;
									}
									case "save": {
										const name = command.name.trim();
										if (name === "") {
											const issue = malformed(
												"give the program a name before saving",
											);
											editor.showStatus("issues", [issue]);
											rail("issues");
											break;
										}
										library.save(name, editor.getProgram());
										Queue.offerUnsafe(
											queue,
											Message.LibraryChanged({
												entries: libraryEntries(library),
											}),
										);
										break;
									}
									case "forget": {
										library.remove(command.name);
										Queue.offerUnsafe(
											queue,
											Message.LibraryChanged({
												entries: libraryEntries(library),
											}),
										);
										break;
									}
									case "charge": {
										editor.setMoveCharge(command.charge);
										break;
									}
									case "highlight": {
										editor.setHighlight(command.nodeId);
										break;
									}
								}
							} catch (error) {
								die(error);
							}
						},
					);

					// Seed the bench with the shipped spinner. Silent: the
					// playground has no server, so an explicit load would imply a
					// push that does not exist.
					const initial = EXAMPLES.spinner;
					if (!initial) {
						die(new Error("the spinner example is missing"));
						return {
							cleanup: (): void => {
								unbind();
							},
						};
					}
					if (!editor.loadProgram(initial, true)) {
						die(new Error("the spinner example has a bad shape"));
						return {
							cleanup: (): void => {
								unbind();
							},
						};
					}
					localIssues = [];
					editor.setMoveCharge(moveChargeOf(1));
					editor.setHighlight(null);
					editor.showStatus("pushed");

					draft(editor.getProgram(), []);
					Queue.offerUnsafe(
						queue,
						Message.LibraryChanged({ entries: libraryEntries(library) }),
					);
					rail("pushed");

					return {
						cleanup: (): void => {
							unbind();
						},
					};
				}),
				(resource) => Effect.sync(resource.cleanup),
			),
		),
});
