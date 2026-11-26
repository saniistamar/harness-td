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

/** The stage's arena mount point — the element the ArenaMount owns.
 *  SINGLE-TARGET CONSTRAINT, with a P9 obligation: there is exactly one
 *  arena mount today; when the workspace adds the miniature arena (two
 *  mounts), dispatch must address a NAMED element (an id per mount), not
 *  this class-wide selector. */
const ARENA_MOUNT_SELECTOR = ".arena-mount";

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

/** The Command side: dispatch to the element into its queue. No element,
 *  no queue — the dispatch is a no-op (the plate names the dead process;
 *  the arm is never silently armed against nothing). */
const dispatch = (command: ArenaCommand): void => {
	const element = document.querySelector(ARENA_MOUNT_SELECTOR);
	if (element === null) return;
	receivers.get(element)?.(command);
};

/** Arm placement: the arena draws the guide ring and emits ClickedRing on
 *  the next ring click. */
export const ArmPlacement = Command.define("ArmPlacement", {
	messages: [Message.CompletedPlacementArm],
	execute: Effect.sync(() => {
		dispatch({ tag: "armed" });
		return Message.CompletedPlacementArm();
	}),
});

/** Clear placement: the guide ring drops and ClickedRing goes quiet. */
export const ClearPlacement = Command.define("ClearPlacement", {
	messages: [Message.CompletedPlacementClear],
	execute: Effect.sync(() => {
		dispatch({ tag: "cleared" });
		return Message.CompletedPlacementClear();
	}),
});
