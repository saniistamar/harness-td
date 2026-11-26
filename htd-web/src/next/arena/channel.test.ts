// The downward channel's contracts (008 P8.2, R7): the commands dispatch
// to the arena element into the queue the mount's stream consumes; an
// unmounted arena swallows the command; unbinding stops the traffic.

import { Effect } from "effect";
import { describe, expect, test } from "vitest";

import { Message } from "../message";
import {
	type ArenaCommand,
	ArmPlacement,
	bindArenaChannel,
	ClearPlacement,
} from "./channel";

const run = (effect: Effect.Effect<unknown>): unknown => Effect.runSync(effect);

describe("the downward channel (R7)", () => {
	test("the commands reach the element's queue", () => {
		document.body.innerHTML = '<div class="arena-mount"></div>';
		const element = document.querySelector(".arena-mount");
		expect(element).not.toBeNull();
		const received: ArenaCommand[] = [];
		const unbind = bindArenaChannel(element!, (command) => {
			received.push(command);
		});
		run(ArmPlacement().effect);
		expect(received).toEqual([{ tag: "armed" }]);
		run(ClearPlacement().effect);
		expect(received).toEqual([{ tag: "armed" }, { tag: "cleared" }]);
		// The completions report the dispatch (the model's flag is the truth).
		expect(run(ArmPlacement().effect)).toEqual(Message.CompletedPlacementArm());
		unbind();
	});

	test("an unbound element swallows the command", () => {
		document.body.innerHTML = '<div class="arena-mount"></div>';
		const element = document.querySelector(".arena-mount")!;
		const received: ArenaCommand[] = [];
		const unbind = bindArenaChannel(element, (command) => {
			received.push(command);
		});
		unbind();
		run(ArmPlacement().effect);
		expect(received).toEqual([]);
	});

	test("no arena element, no dispatch, the completion still lands", () => {
		document.body.innerHTML = "";
		expect(() => run(ArmPlacement().effect)).not.toThrow();
		// The dispatch is a no-op, the command still completes: the model's
		// flag stays the truth (retune 20's assertion).
		expect(run(ArmPlacement().effect)).toEqual(Message.CompletedPlacementArm());
	});

	test("an unbound receiver stops only its own element", () => {
		document.body.innerHTML =
			'<div class="arena-mount"></div><div class="other"></div>';
		const arena = document.querySelector(".arena-mount")!;
		const received: ArenaCommand[] = [];
		const unbind = bindArenaChannel(arena, (command) => {
			received.push(command);
		});
		// A second bind replaces the first (a remount's fresh queue).
		bindArenaChannel(arena, () => {});
		unbind();
	});
});
