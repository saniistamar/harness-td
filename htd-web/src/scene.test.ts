// The shell's scene suite (008 P6.5): the crash view renders in the
// Board's status-plate language with reload as the remedy; the mounted
// processes tear down — a ProcessDied report lands on the plate and the
// dead process's mount ends when the shell stops hosting it. The process
// mount below is the pattern P8.2 and P9.3 apply with the real arena and
// editor; the plate and teardown contracts proven here are the shell's.

import { Option, Schema, Stream } from "effect";
import { inertHtml } from "foldkit/html";
import { defineStream } from "foldkit/mount";
import {
	Command,
	expect,
	given,
	Mount,
	role,
	Subscription,
	scene,
	text,
} from "foldkit/scene";
import { describe, test } from "vitest";
import { ArenaMount } from "./arena/mounts";
import type { Model } from "./main";
import { HoldArrivalArm, init, update, view } from "./main";
import { Message } from "./message";
import { crashView } from "./views/crash";

describe("the crash view", () => {
	test("renders the dark plate, the error, and reload (P6.5)", () => {
		const model = init().model;
		scene(
			{
				update: () => ({ model }),
				view: () =>
					crashView(
						{
							error: new Error("the arena fiber died mid-frame"),
							model,
							message: Option.none(),
						},
						inertHtml,
					),
			},
			given(model),
			expect(text("the board went dark")).toExist(),
			expect(text("the arena fiber died mid-frame")).toExist(),
			expect(role("button", { name: "Reload" })).toExist(),
		);
	});
});

// The P8/P9 mount pattern, standing in for the arena and the editor: a
// mounted process whose stream reports its own death (R4) — the mount's
// messages land in the shell's Message union through OnMount.
const TestProcess = defineStream("TestProcess", {
	args: { name: Schema.String },
	messages: [Message.ProcessDied],
	execute: () => Stream.never,
});

// The shell hosts its processes while they live; a ProcessDied report both
// names the plate and stops the hosting (no auto-restart — reload is the
// remedy), so the mounted stream tears down.
const hostingView = (model: Model, h: Parameters<typeof view>[1]) => {
	const shell = view(model, h);
	return {
		title: shell.title,
		body: h.div(
			[],
			[
				...(model.deadProcesses.length === 0
					? [h.div([h.OnMount(TestProcess({ name: "arena" }))])]
					: []),
				shell.body,
			],
		),
	};
};

describe("the mounted processes", () => {
	test("a ProcessDied report names the plate and tears the mount down (R4)", () => {
		scene(
			{ update, view: hostingView },
			given(init().model),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			Mount.resolve(TestProcess, Message.ProcessDied({ name: "arena" })),
			expect(text("dead process: arena")).toExist(),
			Mount.expectEnded(TestProcess),
		);
	});
});

describe("the shell's view", () => {
	test("the veil shows on transport-stale and lifts on applied (W8)", () => {
		scene(
			{ update, view },
			given(init().model),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			Subscription.emit(Message.Disconnected({ reason: "socket closed" })),
			expect(text("reconnecting — the board holds")).toBeVisible(),
			Subscription.emit(Message.Applied()),
			Command.resolve(HoldArrivalArm, Message.CompletedArrivalArmHold()),
			// The veil renders persistently (the fade runs both ways, 008
			// P7.5): lifted it rests hidden, not gone.
			expect(text("reconnecting — the board holds")).not.toBeVisible(),
		);
	});

	test("the status line carries the connection truth and current health (R9)", () => {
		const summary = init().model.hud;
		scene(
			{ update, view },
			given(init().model),
			Mount.resolveAll([ArenaMount, Message.CompletedPlacementArm()]),
			Subscription.emit(Message.Connected({ identity: "abc123def45678" })),
			expect(text("connected abc123def4…")).toExist(),
			Subscription.emit(
				Message.GotGameChange({
					summary: { ...summary, stale: true },
					events: [],
				}),
			),
			expect(text("connected abc123def4… · transport stale")).toExist(),
		);
	});
});
