// The editor process (008 P9.3): a Mount.defineStream whose stream owns
// the draft — the Editor instance builds its DOM inside the mount's
// element (graph, wires, and the W4 status rail on its bottom edge), and
// the Library (localStorage persistence) lives here too. The draft and
// the saved programs never touch the shell's model; the model mirrors
// only the library's render data through LibraryChanged.
//
// Props and channels (R7 — mount args are captured at mount and never
// refreshed): the mount takes ONE arg — the module whose program to load
// (the coarse keyed-remount case; the view keys the element by the module
// id). The executing-node highlight and the wave-scaled move charge ride
// no channel at all: this process samples them from the shared game
// database at the D7 cadence, the arena's own read-only discipline (R8:
// only the handlers write). The W4 push states arrive through the
// downward channel (editor/channel.ts); idle/danger and the validation
// issues stay editor-local (W5's validation never leaves the editor).
//
// Upward, the mount emits ProgramChanged once per VALID edit (validation
// happens here, before the emit — the old app gated invalid programs
// locally before the wire and this port carries that), and LibraryChanged
// after any library mutation and once at mount. R4: a defect in the
// channel or the change path is caught, one ProcessDied report names the
// process, and the mount goes quiet — no auto-restart; reload is the
// remedy.

import { Effect, Fiber, Queue, Schema, Stream } from "effect";
import { defineStream } from "foldkit/mount";
import type { Module } from "../../module_bindings/types";
import { readModules } from "../game/db/store";
import { Message } from "../message";
import { borrowGameDb } from "../shell/db";
import { MOTION } from "../tokens";
import {
	bindEditorChannel,
	type EditorCommand,
	type EditorIssueRow,
} from "./channel";
import { moveChargeOf } from "./cost";
import { Editor } from "./editor";
import { Library } from "./library";
import { EXAMPLES } from "./programs";
import type { Issue } from "./types";
import { validate } from "./validate";

/** What the editor mount emits upward (the arena's Emit shape). */
type EditorEmit =
	| ReturnType<typeof Message.ProgramChanged>
	| ReturnType<typeof Message.LibraryChanged>
	| ReturnType<typeof Message.ProcessDied>;

/** The module row columns this process reads — the shared store is read
 *  through the same call the arena's frame loop makes. */
const readModule = (moduleId: number): Module | null => {
	const { db } = borrowGameDb();
	return readModules(db).find((m) => m.id === moduleId) ?? null;
};

/** The world singleton's wave column (the move-charge mirror's input) —
 *  the arena's readWorldRow pattern, typed down to the one column. */
interface WaveCells {
	readonly wave: number;
}

const readWave = (): number => {
	const { db } = borrowGameDb();
	return db.store.hasRow("worlds", "world")
		? (db.store.getRow("worlds", "world") as unknown as WaveCells).wave
		: 0;
};

const toIssue = (issue: EditorIssueRow): Issue => ({
	code: issue.code,
	message: issue.message,
	...(issue.nodeId !== null ? { nodeId: issue.nodeId } : {}),
});

/** The library's render data: names and stamps only — the programs stay
 *  in localStorage, never in the model. */
const libraryEntries = (
	library: Library,
): Array<{ name: string; savedAt: number }> =>
	library.list().map((entry) => ({ name: entry.name, savedAt: entry.savedAt }));

/** One row-read beat: the executing-node highlight of the mounted module
 *  and the wave-scaled move charge. The writers are flip-guarded
 *  themselves (setHighlight/setMoveCharge no-op on equality), so the D7
 *  cadence carries no flicker. */
const readLive = (moduleId: number | null, editor: Editor): void => {
	if (moduleId !== null) {
		const row = readModule(moduleId);
		editor.setHighlight(row?.currentNode ? row.currentNode : null);
	}
	editor.setMoveCharge(moveChargeOf(readWave()));
};

// ---- the mount ----

export const EditorMount = defineStream("editor", {
	args: { moduleId: Schema.NullOr(Schema.Number) },
	messages: [
		Message.ProgramChanged,
		Message.LibraryChanged,
		Message.ProcessDied,
	],
	execute: ({ element, viewStateChanges, moduleId }) =>
		Stream.callback<EditorEmit>((queue) =>
			Effect.acquireRelease(
				Effect.sync(() => {
					// The foldkit mount hands over the live Element; the Editor
					// builds inside it (it needs the HTMLElement surface).
					const editor = new Editor(element as HTMLElement);
					const library = new Library();

					let died = false;
					const die = (error: unknown): void => {
						if (died) return;
						died = true;
						console.error("[editor] the editor process died", error);
						Queue.offerUnsafe(queue, Message.ProcessDied({ name: "editor" }));
					};

					// The coarse load (the prop): the selected module's live
					// program, loaded silently — the server already runs it,
					// pushing it back is a wasted round-trip (W3's discipline
					// carried from app.ts's selectModule).
					if (moduleId === null) {
						editor.clearGraph();
						editor.showStatus("idle");
					} else {
						const row = readModule(moduleId);
						if (!row?.programJson) {
							// W2: an idle module shows the clear state — never
							// the previous module's graph.
							editor.clearGraph();
							editor.showStatus("idle");
						} else {
							try {
								const parsed = JSON.parse(row.programJson);
								if (!editor.loadProgram(parsed, true))
									throw new Error("shape mismatch");
								// The server already runs it; R15c renders this
								// state "live ✓".
								editor.showStatus("pushed");
							} catch {
								// W3: a version/shape mismatch clears the canvas
								// and surfaces — no other module's name rides
								// over a stale graph.
								editor.clearGraph();
								editor.showStatus("issues", [
									{
										code: "E_MALFORMED",
										message: `module ${moduleId}'s program is unreadable — cleared`,
									},
								]);
							}
						}
					}

					// W13: the opening charge lands before the first sample.
					editor.setMoveCharge(moveChargeOf(readWave()));

					// The change path: validation stays inside the editor (W5)
					// — invalid programs flag the rail here and never emit; a
					// valid edit emits once and the shell settles and pushes.
					editor.onChange = (p) => {
						try {
							const raw = JSON.stringify(p);
							const issues = validate(p, raw);
							if (issues.length > 0) {
								editor.showStatus("issues", issues);
								return;
							}
							Queue.offerUnsafe(
								queue,
								Message.ProgramChanged({ programJson: raw }),
							);
						} catch (error) {
							die(error);
						}
					};

					// The downward channel (R7): the queue the shell's
					// commands land in.
					const unbind = bindEditorChannel(
						element,
						(command: EditorCommand) => {
							try {
								switch (command.tag) {
									case "status": {
										editor.showStatus(
											command.kind,
											command.issues.map(toIssue),
										);
										break;
									}
									case "load": {
										if (command.source.tag === "example") {
											const program = EXAMPLES[command.source.name];
											// Explicit loads emit — the old app's
											// example load pushed; this carries it.
											if (program) editor.loadProgram(program);
											break;
										}
										const res = library.load(command.source.name);
										if (res.stale) {
											// The stale-version refusal UX carries
											// unchanged: refuse, never load.
											editor.showStatus("issues", [
												{
													code: "E_VERSION",
													message: `library program "${command.source.name}" has a stale version — refusing to load`,
												},
											]);
										} else if (res.entry) {
											if (!editor.loadProgram(res.entry.program)) {
												editor.clearGraph();
												editor.showStatus("issues", [
													{
														code: "E_MALFORMED",
														message: `library program "${command.source.name}" has a bad shape — cleared`,
													},
												]);
											}
										}
										break;
									}
									case "add": {
										editor.addNode(command.typeKey);
										break;
									}
									case "clear": {
										// W18: the clear idiom — the red armed state.
										editor.loadClear();
										break;
									}
									case "save": {
										const name = command.name.trim();
										if (name === "") break;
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
								}
							} catch (error) {
								die(error);
							}
						},
					);

					// The library's render data mirrors once at mount, so the
					// shelf draws the saved rows without holding programs.
					Queue.offerUnsafe(
						queue,
						Message.LibraryChanged({ entries: libraryEntries(library) }),
					);

					// The D7 sampler (the caller's scope owns the handle).
					let sampler = window.setInterval(() => {
						try {
							readLive(moduleId, editor);
						} catch (error) {
							die(error);
						}
					}, MOTION.highlightMs);

					// A paused historical render stops the sampler (a replay's
					// DOM must not take live writes); a resumed live view
					// restarts it. The fiber is interrupted at release.
					const viewStateFiber = Effect.runFork(
						Stream.runForEach(viewStateChanges, (viewState) =>
							Effect.sync(() => {
								window.clearInterval(sampler);
								sampler =
									viewState === "Paused"
										? 0
										: window.setInterval(() => {
												try {
													readLive(moduleId, editor);
												} catch (error) {
													die(error);
												}
											}, MOTION.highlightMs);
							}),
						),
					);

					return {
						viewStateFiber,
						cleanup: (): void => {
							window.clearInterval(sampler);
							unbind();
						},
					};
				}),
				(resource) =>
					Effect.gen(function* () {
						yield* Fiber.interrupt(resource.viewStateFiber);
						resource.cleanup();
					}),
			),
		),
});
