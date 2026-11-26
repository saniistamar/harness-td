// The arena's downward channel (008 P8.2, R7): foldkit props are captured
// at mount and never refreshed, so shell → arena state (placement
// armed/cleared) rides a Command dispatched to the arena's element into
// the queue the mount's stream consumes. The channel is the queue: the
// mount binds a receiver for its element at acquire and unbinds at
// release; the commands locate the element and hand the command over.
// An unmounted or dead arena swallows the command — the model's
// `placing` flag stays the shell's truth.

import { Effect } from "effect";
import { Command } from "foldkit";

import { Message } from "../message";

/** What the shell can tell the arena: placement armed, placement cleared
 *  (the armed/cleared pair of R7). */
export type ArenaCommand =
	| { readonly tag: "armed" }
	| { readonly tag: "cleared" };

/** Which arena mount point a command addresses: the stage's arena or the
 *  workspace miniature (008 P9, the recorded P8 obligation — dispatch
 *  addresses a NAMED element id per mount, never a class-wide selector). */
export type ArenaTarget = "stage" | "mini";

/** The named mount points (views/stage.ts owns "arena-stage"; the
 *  workspace miniature's plate owns "arena-mini"). */
const ARENA_TARGET_IDS: Record<ArenaTarget, string> = {
	stage: "arena-stage",
	mini: "arena-mini",
};

/** The queue the mount's stream consumes, keyed by the element it owns. */
const receivers = new WeakMap<Element, (command: ArenaCommand) => void>();

/** Bind the element's receiver; the returned unbind runs at release, so
 *  a dead mount never receives a younger command. */
export const bindArenaChannel = (
	element: Element,
	receive: (command: ArenaCommand) => void,
): (() => void) => {
	receivers.set(element, receive);
	return () => {
		if (receivers.get(element) === receive) receivers.delete(element);
	};
};

/** The Command side: dispatch to the named element into its queue. No
 *  element, no queue — the dispatch is a no-op (the plate names the dead
 *  process; the arm is never silently armed against nothing). */
const dispatch = (target: ArenaTarget, command: ArenaCommand): void => {
	const element = document.getElementById(ARENA_TARGET_IDS[target]);
	if (element === null) return;
	receivers.get(element)?.(command);
};

/** Arm placement: the arena draws the guide ring and emits ClickedRing on
 *  the next ring click. In play mode the workspace miniature is the
 *  placement surface — the stage is never armed anymore (008 P9). */
export const ArmPlacement = Command.define("ArmPlacement", {
	messages: [Message.CompletedPlacementArm],
	execute: Effect.sync(() => {
		dispatch("mini", { tag: "armed" });
		return Message.CompletedPlacementArm();
	}),
});

/** Clear placement: the guide ring drops and ClickedRing goes quiet. */
export const ClearPlacement = Command.define("ClearPlacement", {
	messages: [Message.CompletedPlacementClear],
	execute: Effect.sync(() => {
		dispatch("mini", { tag: "cleared" });
		return Message.CompletedPlacementClear();
	}),
});
