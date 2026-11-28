// The inspector's read-only canvas mount. It owns no draft and no write
// path: it reads the selected tower's row from the shared game database,
// renders the program with the editor core's grammar, marks the executing
// node, and re-renders only when the program, the live node or the host
// width changes. A defect is reported once as a dead process.

import { Effect, Queue, Schema, Stream } from "effect";
import { defineStream } from "foldkit/mount";
import { readTowers } from "../game/db/store";
import { Message } from "../message";
import { borrowGameDb } from "../shell/db";
import { MOTION } from "../tokens";
import { renderCanvas } from "./render";

const REFRESH_MS = MOTION.highlightMs;

export const InspectorCanvasMount = defineStream("inspector-canvas", {
	args: { towerId: Schema.NullOr(Schema.Number) },
	messages: [Message.ProcessDied],
	execute: ({ element, towerId }) =>
		Stream.callback((queue) =>
			Effect.acquireRelease(
				Effect.sync(() => {
					let lastProgram = "";
					let lastNode = "";
					let lastWidth = -1;
					let died = false;

					const die = (error: unknown): void => {
						if (died) return;
						died = true;
						console.error("[inspector] the canvas process died", error);
						Queue.offerUnsafe(
							queue,
							Message.ProcessDied({ name: "inspector canvas" }),
						);
					};

					const draw = (): void => {
						try {
							if (died) return;
							if (towerId === null) {
								element.textContent = "";
								const empty = document.createElement("div");
								empty.className = "canvas-empty";
								empty.textContent = "no tower selected";
								element.append(empty);
								return;
							}
							const { db } = borrowGameDb();
							const row = readTowers(db).find((m) => m.id === towerId);
							const program = row?.programJson ?? "";
							const node = row?.currentNode ?? "";
							const width = element.clientWidth;
							if (
								program === lastProgram &&
								node === lastNode &&
								width === lastWidth
							)
								return;
							lastProgram = program;
							lastNode = node;
							lastWidth = width;
							element.textContent = "";
							if (program.length === 0) {
								const empty = document.createElement("div");
								empty.className = "canvas-empty";
								empty.textContent = "no program loaded";
								element.append(empty);
								return;
							}
							renderCanvas(
								element,
								JSON.parse(program),
								"read-only",
								node,
								"contain",
							);
						} catch (error) {
							die(error);
						}
					};

					draw();
					const timer = window.setInterval(draw, REFRESH_MS);
					return () => window.clearInterval(timer);
				}),
				(cleanup) => Effect.sync(cleanup),
			),
		),
});
