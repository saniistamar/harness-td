// The product's arena bindings (019 P8.1): the shared arena lib's mount
// factory bound to the shell — the created-once game database service
// (R8: one writer, registered at entry) and the shell's message union —
// plus the placement Commands the workspace's miniature answers. The lib
// (`mount.ts`, `channel.ts`) imports neither the shell nor the message
// union; only this glue does.

import { Effect } from "effect";
import { Command } from "foldkit";

import { Message } from "../message";
import { borrowGameDb } from "../shell/db";
import { type ArenaCommand, sendArenaCommand } from "./channel";
import { arenaMount } from "./mount";

/** The stage's arena mount: the full profile (008 P9), bound to the
 *  shell's database and messages. */
export const ArenaMount = arenaMount("arena", "stage", {
	borrow: borrowGameDb,
	clicked: Message.ClickedRing,
	died: Message.ProcessDied,
});

/** The workspace miniature's arena mount: the compact profile (008 P9),
 *  same glyph contract, dropped FX layers, the named "arena-mini"
 *  element the channel's mini dispatch addresses. */
export const MiniatureArenaMount = arenaMount("arena-mini", "compact", {
	borrow: borrowGameDb,
	clicked: Message.ClickedRing,
	died: Message.ProcessDied,
});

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

/** The Command side: dispatch to the named element into its queue. No
 *  element, no queue — the dispatch is a no-op (the plate names the dead
 *  process; the arm is never silently armed against nothing). */
const dispatch = (target: ArenaTarget, command: ArenaCommand): void => {
	const element = document.getElementById(ARENA_TARGET_IDS[target]);
	if (element === null) return;
	sendArenaCommand(element, command);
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
