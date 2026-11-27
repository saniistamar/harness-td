// The canvas showcase's read-only mounts (019 P8.2): a small stream per
// crop that renders one program through the shared canvas lib at acquire
// and owns nothing — no draft, no listeners, no write path, and no arena
// anywhere. Refits once more after the fonts settle (the crop's width
// does not change; the fit only reads the host box).

import { Effect, Queue, Stream } from "effect";
import { defineStream } from "foldkit/mount";
import { renderCanvas } from "../../../src/canvas/render";
import type { ProgramJson } from "../../../src/editor/types";
import { Message } from "./message";

type CanvasEmit =
	| ReturnType<typeof Message.CompletedCanvas>
	| ReturnType<typeof Message.CanvasDied>;

export const CanvasMount = (crop: string, program: ProgramJson) =>
	defineStream(`canvas-${crop}`, {
		messages: [Message.CompletedCanvas, Message.CanvasDied],
		execute: ({ element }) =>
			Stream.callback<CanvasEmit>((queue) =>
				Effect.acquireRelease(
					Effect.sync(() => {
						try {
							renderCanvas(element, program, `${crop} crop · read-only`);
							// The fit reads the host box; a settled-layout refit
							// keeps the scale honest once the host has its box.
							const refit = window.setTimeout(() => {
								renderCanvas(element, program, `${crop} crop · read-only`);
							}, 120);
							return refit;
						} catch (error) {
							Queue.offerUnsafe(
								queue,
								Message.CanvasDied({ reason: String(error) }),
							);
							return undefined;
						}
					}),
					(refit) =>
						Effect.sync(() => {
							if (refit !== undefined) window.clearTimeout(refit);
						}),
				),
			),
	});
