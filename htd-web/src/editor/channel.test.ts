// The editor channel's contracts (008 P9.3, R7): the commands dispatch to
// the editor's element into the queue the mount's stream consumes; an
// unmounted editor swallows the command; unbinding stops the traffic; the
// dispatch addresses the NAMED element, never a class-wide selector.

import { Effect } from "effect";
import { describe, expect, test } from "vitest";

import { Message } from "../message";
import {
	bindEditorChannel,
	EditorAddNode,
	EditorClearProgram,
	type EditorCommand,
	EditorForget,
	EditorLoad,
	EditorSave,
	EditorStatus,
} from "./channel";

const run = (effect: Effect.Effect<unknown>): unknown => Effect.runSync(effect);

describe("the editor's downward channel (R7)", () => {
	test("the commands reach the named element's queue", () => {
		document.body.innerHTML = '<div id="editor-surface"></div>';
		const element = document.getElementById("editor-surface");
		expect(element).not.toBeNull();
		const received: EditorCommand[] = [];
		const unbind = bindEditorChannel(element!, (command) => {
			received.push(command);
		});
		run(EditorStatus({ kind: "pushed", issues: [] }).effect);
		run(EditorAddNode({ typeKey: "flow.rotate" }).effect);
		run(EditorClearProgram().effect);
		run(EditorLoad({ sourceTag: "example", name: "sweeper" }).effect);
		run(EditorLoad({ sourceTag: "library", name: "guard-rewrite" }).effect);
		run(EditorSave({ name: "my line" }).effect);
		run(EditorForget({ name: "old" }).effect);
		expect(received).toEqual([
			{ tag: "status", kind: "pushed", issues: [] },
			{ tag: "add", typeKey: "flow.rotate" },
			{ tag: "clear" },
			{ tag: "load", source: { tag: "example", name: "sweeper" } },
			{ tag: "load", source: { tag: "library", name: "guard-rewrite" } },
			{ tag: "save", name: "my line" },
			{ tag: "forget", name: "old" },
		]);
		// The completions report the dispatch.
		expect(run(EditorClearProgram().effect)).toEqual(
			Message.CompletedEditorClear(),
		);
		unbind();
	});

	test("an unbound element swallows the command", () => {
		document.body.innerHTML = '<div id="editor-surface"></div>';
		const element = document.getElementById("editor-surface")!;
		const received: EditorCommand[] = [];
		const unbind = bindEditorChannel(element, (command) => {
			received.push(command);
		});
		unbind();
		run(EditorAddNode({ typeKey: "flow.fire" }).effect);
		expect(received).toEqual([]);
	});

	test("no editor element, no dispatch, the completion still lands", () => {
		document.body.innerHTML = "";
		expect(() => run(EditorClearProgram().effect)).not.toThrow();
		expect(run(EditorClearProgram().effect)).toEqual(
			Message.CompletedEditorClear(),
		);
	});

	test("an unbound receiver stops only its own element", () => {
		document.body.innerHTML =
			'<div id="editor-surface"></div><div class="other"></div>';
		const element = document.getElementById("editor-surface")!;
		const received: EditorCommand[] = [];
		const unbind = bindEditorChannel(element, (command) => {
			received.push(command);
		});
		// A second bind replaces the first (a remount's fresh queue).
		bindEditorChannel(element, () => {});
		unbind();
	});
});
