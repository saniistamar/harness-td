// The editor process's mount contracts (008 P10.5 MUST 2 — Joe MUST 2,
// Zach MUST 4): R4 death (one ProcessDied, no emission after — mirroring
// the arena loop's shape), the W3 malformed-row clear, and the glue that
// assembles the primitives (a remount on a valid row reads the rail's
// status; one valid edit emits exactly one ProgramChanged). The mount is
// driven the way the runtime drives it: its stream against a live element,
// the downward channel through the real Command instances.

import { Effect, Fiber, Stream } from "effect";
import { liveViewStateChanges } from "foldkit/mount";
import { describe, expect, test, vi } from "vitest";

import { createGameStore } from "../game/db/store";
import { createHandlers } from "../game/handlers";
import {
	flush,
	moduleRow,
	scriptedClock,
	worldRow,
} from "../game/testing/rows";
import { Message } from "../message";
import { registerGameDb } from "../shell/db";
import { EDITOR_SURFACE_ID, EditorAddNode, EditorSave } from "./channel";
import { Library } from "./library";
import { EditorMount } from "./mount";
import { EXAMPLES } from "./programs";

// The mount's upward emissions (mount.ts's own EditorEmit subset).
type EditorEmit = Extract<
	Message,
	{ _tag: "ProgramChanged" | "LibraryChanged" | "ProcessDied" }
>;

// The borrow seam (R8): the entry registers the created-once service once.
// Module scope keeps that discipline per test file.
const db = createGameStore();
const { clock, set: setNow } = scriptedClock();
const handlers = createHandlers(db, clock);
registerGameDb({ db, handlers, clock });

/** Seed the world and one module row the mount's reads see. */
const seed = async (moduleId: number, programJson: string): Promise<void> => {
	setNow(100 * 50);
	handlers.world(worldRow(100));
	handlers.moduleUpserted(moduleRow(moduleId, 2, 3, { programJson }));
	await flush();
};

const beat = async (): Promise<void> => {
	// The mount's offers land through Effect's queue, whose wakes flush on
	// a host macrotask tick — the test yields exactly one, deterministically
	// (a zero timeout is a scheduler yield, not a duration guess; a fake
	// clock cannot drive the real fibers). Executor form: the lib is
	// ES2022, which predates Promise.withResolvers.
	const promise = new Promise<void>((resolve) => {
		setTimeout(resolve, 0);
	});
	await promise;
};

/** Run the mount's stream against a live element with the R7 surface id,
 *  let the caller drive it, then release. Collects the emissions. */
const runMount = async (
	moduleId: number,
	drive: (element: HTMLElement) => Promise<void>,
): Promise<EditorEmit[]> => {
	window.localStorage.clear();
	const element = document.createElement("div");
	element.id = EDITOR_SURFACE_ID;
	document.body.append(element);
	const emitted: EditorEmit[] = [];
	const fiber = Effect.runFork(
		Stream.runForEach(
			EditorMount({ moduleId }).f(element, liveViewStateChanges),
			(message) =>
				Effect.sync(() => {
					emitted.push(message);
				}),
		),
	);
	await beat();
	await drive(element);
	await beat();
	await Effect.runPromise(Fiber.interrupt(fiber));
	element.remove();
	return emitted;
};

describe("the editor mount", () => {
	test("a poisoned dependency dies once: one ProcessDied, no emission after (R4)", async () => {
		await seed(1, '{"version":1}');
		// The poisoned dependency is the library's store: the save path
		// throws inside the mount's channel consume — the die() guard's
		// catch.
		const poisoned = vi
			.spyOn(Library.prototype, "save")
			.mockImplementation(() => {
				throw new Error("the store refused");
			});
		try {
			const emitted = await runMount(1, async () => {
				await Effect.runPromise(EditorSave({ name: "keep" }).effect);
				await beat();
				// A later command rides the dead process: the latch holds,
				// the mount stays quiet — no second report, no mirror.
				await Effect.runPromise(EditorSave({ name: "keep" }).effect);
				await beat();
			});
			expect(emitted).toEqual([
				Message.LibraryChanged({ entries: [] }),
				Message.ProcessDied({ name: "editor" }),
			]);
		} finally {
			poisoned.mockRestore();
		}
	});

	test("a seeded row with malformed programJson clears the bench and the rail carries E_MALFORMED (W3)", async () => {
		await seed(2, '{"version":1,"nodes":');
		const emitted = await runMount(2, async (element) => {
			// The stale graph never rides over: the bench is at the idle
			// start-only state (one start node, no wires), the rail names
			// the unreadable program.
			expect(element.querySelectorAll(".node")).toHaveLength(1);
			expect(element.querySelector(".node")?.textContent).toContain("start");
			expect(element.querySelector(".wire")).toBeNull();
			expect(element.querySelector(".editor-status")?.textContent).toContain(
				"E_MALFORMED",
			);
		});
		// The malformed load emits nothing on its own; only the mount's
		// library mirror fires.
		expect(emitted).toEqual([Message.LibraryChanged({ entries: [] })]);
	});

	test("a remount on a valid row reads the rail's status, and one valid edit emits exactly one ProgramChanged", async () => {
		const spinner = EXAMPLES.spinner!;
		await seed(2, '{"version":1,"nodes":');
		await seed(3, JSON.stringify(spinner));
		// The coarse keyed-remount case: the malformed module's mount ends,
		// the valid module's begins — the rail reads its live program.
		await runMount(2, async () => {});
		const emitted = await runMount(3, async (element) => {
			// R15c: the server already runs it — the rail reads "live ✓",
			// and no stale E_MALFORMED rides over from module 2.
			expect(element.querySelector(".status-pushed")?.textContent).toBe(
				"live ✓",
			);
			expect(element.querySelector(".status-err")).toBeNull();
			// One valid edit (validation stays editor-local, W5): exactly
			// one ProgramChanged.
			await Effect.runPromise(
				EditorAddNode({ typeKey: "value.constant" }).effect,
			);
			await beat();
		});
		expect(emitted.filter((m) => m._tag === "ProcessDied")).toHaveLength(0);
		const changed = emitted.filter((m) => m._tag === "ProgramChanged");
		expect(changed).toHaveLength(1);
		const program = JSON.parse(changed[0]!.programJson) as {
			version: number;
			nodes: Array<{ type: string }>;
			edges: unknown[];
		};
		expect(program.version).toBe(1);
		// The draft: the loaded example plus exactly the one added node.
		expect(program.nodes).toHaveLength(spinner.nodes.length + 1);
		expect(program.nodes.at(-1)?.type).toBe("value.constant");
		expect(program.edges).toHaveLength(spinner.edges.length);
	});
});
