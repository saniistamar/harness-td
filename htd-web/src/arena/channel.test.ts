// The downward channel's contracts (008 P8.2, R7; 008 P9 named targets):
// the commands dispatch to the NAMED arena element — arm/clear address
// "arena-mini" (the workspace miniature is the placement surface; the
// stage is never armed) — into the queue the mount's stream consumes. A
// stage-bound receiver never hears a mini-aimed command; an unmounted
// arena swallows the command; unbinding stops only its own traffic.

import { Effect } from "effect";
import { describe, expect, test } from "vitest";

import { Message } from "../message";
import { type ArenaCommand, bindArenaChannel } from "./channel";
import { ArmPlacement, ClearPlacement } from "./mounts";

const run = (effect: Effect.Effect<unknown>): unknown => Effect.runSync(effect);

describe("the downward channel (R7, named targets)", () => {
	test("the commands reach the mini element's queue, never the stage's", () => {
		document.body.innerHTML =
			'<div id="arena-stage"></div><div id="arena-mini"></div>';
		const stage = document.getElementById("arena-stage")!;
		const mini = document.getElementById("arena-mini")!;
		const stageReceived: ArenaCommand[] = [];
		const miniReceived: ArenaCommand[] = [];
		const unbindStage = bindArenaChannel(stage, (command) => {
			stageReceived.push(command);
		});
		const unbindMini = bindArenaChannel(mini, (command) => {
			miniReceived.push(command);
		});
		run(ArmPlacement().effect);
		expect(miniReceived).toEqual([{ tag: "armed" }]);
		expect(stageReceived).toEqual([]);
		run(ClearPlacement().effect);
		expect(miniReceived).toEqual([{ tag: "armed" }, { tag: "cleared" }]);
		expect(stageReceived).toEqual([]);
		// The completions report the dispatch (the model's flag is the truth).
		expect(run(ArmPlacement().effect)).toEqual(Message.CompletedPlacementArm());
		unbindStage();
		unbindMini();
	});

	test("an unbound element swallows the command", () => {
		document.body.innerHTML = '<div id="arena-mini"></div>';
		const element = document.getElementById("arena-mini")!;
		const received: ArenaCommand[] = [];
		const unbind = bindArenaChannel(element, (command) => {
			received.push(command);
		});
		unbind();
		run(ArmPlacement().effect);
		expect(received).toEqual([]);
	});

	test("no mini element, no dispatch, the completion still lands", () => {
		// The stage's element alone does not satisfy a mini-aimed dispatch:
		// the named id is the address, not any arena mount point.
		document.body.innerHTML = '<div id="arena-stage"></div>';
		const received: ArenaCommand[] = [];
		const unbind = bindArenaChannel(
			document.getElementById("arena-stage")!,
			(command) => {
				received.push(command);
			},
		);
		expect(() => run(ArmPlacement().effect)).not.toThrow();
		expect(received).toEqual([]);
		// The dispatch is a no-op, the command still completes: the model's
		// flag stays the truth (retune 20's assertion).
		expect(run(ClearPlacement().effect)).toEqual(
			Message.CompletedPlacementClear(),
		);
		unbind();
	});

	test("a rebinding replaces the first receiver; a stale unbind stops only its own", () => {
		document.body.innerHTML = '<div id="arena-mini"></div>';
		const mini = document.getElementById("arena-mini")!;
		const first: ArenaCommand[] = [];
		const unbindFirst = bindArenaChannel(mini, (command) => {
			first.push(command);
		});
		const second: ArenaCommand[] = [];
		const unbindSecond = bindArenaChannel(mini, (command) => {
			second.push(command);
		});
		// The remount's stale unbind must not cut the live binding.
		unbindFirst();
		run(ArmPlacement().effect);
		expect(first).toEqual([]);
		expect(second).toEqual([{ tag: "armed" }]);
		unbindSecond();
		run(ArmPlacement().effect);
		expect(second).toEqual([{ tag: "armed" }]);
	});
});
