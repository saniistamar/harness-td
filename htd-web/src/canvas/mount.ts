// The inspector's read-only canvas mount. It owns no draft and no write
// path: it reads the selected tower's row from the shared game database,
// renders the program with the editor core's grammar, and re-renders only
// when the program, the host box changes — the live node highlight is a
// class toggle, so a pan survives a tick. `fit` picks the frame: `whole`
// for the right panel's preview, `actual` (100%, drag-pan) for the
// Modules reading area. A defect is reported once as a dead process.

import { Effect, Queue, Schema, Stream } from "effect";
import { defineStream } from "foldkit/mount";
import { readTowers } from "../game/db/store";
import { Message } from "../message";
import { borrowGameDb } from "../shell/db";
import { MOTION } from "../tokens";
import { renderCanvas, setExecutingNode } from "./render";

const REFRESH_MS = MOTION.highlightMs;

export const InspectorCanvasMount = defineStream("inspector-canvas", {
	args: {
		towerId: Schema.NullOr(Schema.Number),
		fit: Schema.Literals(["actual", "whole"]),
	},
	messages: [Message.ProcessDied],
	execute: ({ element, towerId, fit }) =>
		Stream.callback((queue) =>
			Effect.acquireRelease(
				Effect.sync(() => {
					let lastProgram = "";
					let lastNode = "";
					let lastWidth = -1;
					let lastHeight = -1;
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
							const height = element.clientHeight;
							if (
								program === lastProgram &&
								width === lastWidth &&
								height === lastHeight
							) {
								if (node !== lastNode) {
									lastNode = node;
									setExecutingNode(element, node.length > 0 ? node : null);
								}
								return;
							}
							lastProgram = program;
							lastNode = node;
							lastWidth = width;
							lastHeight = height;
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
								node.length > 0 ? node : null,
								fit,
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
