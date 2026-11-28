// The zoomed Tower camera process (027 D12, PNG 2): the shared arena
// lib's loop and painter over the camera viewport that centres the
// selected Tower — realtime, the world exactly as the stage draws it,
// framed on the Tower's neighbourhood. No clicks (the stage owns the
// selection), no store writes, and the process supervises itself (R4) —
// one death report, the loop ends, no auto-restart.

import { Effect, Fiber, Queue, Schema, Stream } from "effect";
import { defineStream } from "foldkit/mount";
import type { Clock } from "../game/db/clock";
import { type GameStore, readTower } from "../game/db/store";
import { ARENA } from "../tokens";
import { createArenaLoop, type DiedCtor } from "./mount";

/** The camera's host bindings: the created-once game database (the borrow
 *  seam, R8/P8) and the death report — the same seam the stage's mount
 *  binds, minus the picks. */
export interface TowerCamBindings {
	readonly borrow: () => { readonly db: GameStore; readonly clock: Clock };
	readonly died: DiedCtor;
}

/** The camera mount factory, parameterized by process name and host
 *  bindings. The argument is the Tower's id (or null): the camera centres
 *  its row's place every frame; with no Tower to centre it answers the
 *  locked camera and the overlay shows the whole arena. */
export const towerCameraMount = (
	processName: string,
	bindings: TowerCamBindings,
) =>
	defineStream(processName, {
		args: { towerId: Schema.NullOr(Schema.Number) },
		messages: [bindings.died],
		execute: ({ element, towerId, viewStateChanges }) =>
			Stream.callback((queue) =>
				Effect.acquireRelease(
					Effect.sync(() => {
						const { db, clock } = bindings.borrow();

						// The canvas: owned by the mount, sized to its element; the
						// one fade-in, both profiles (008 R15a).
						const canvas = document.createElement("canvas");
						canvas.style.display = "block";
						canvas.style.width = "100%";
						canvas.style.height = "100%";
						canvas.style.opacity = "0";
						canvas.style.transition = `opacity ${ARENA.fadeInMs}ms ease`;
						element.appendChild(canvas);
						const ctx = canvas.getContext("2d");

						const loop = createArenaLoop(
							{
								db,
								clock,
								processName,
								requestFrame: (callback) => requestAnimationFrame(callback),
								cancelFrame: (handle) => cancelAnimationFrame(handle as number),
								hidden: () => document.visibilityState === "hidden",
								reduced: () =>
									window.matchMedia("(prefers-reduced-motion: reduce)").matches,
								size: () => ({
									width: element.clientWidth,
									height: element.clientHeight,
								}),
								dpr: () => window.devicePixelRatio || 1,
								ctx,
								canvas,
								camera: () => {
									if (towerId === null) return null;
									const tower = readTower(db, towerId);
									return tower === null ? null : { x: tower.x, y: tower.y };
								},
								died: (name) => bindings.died({ name }),
								emit: (message) => Queue.offerUnsafe(queue, message),
							},
							// The compact profile: the overlay is a reading camera —
							// the light pools, the tracers' ribbons and the marks
							// stay on the stage.
							"compact",
						);

						// Resize with the device pixel ratio; the manual resume
						// frame on visible gives the resume beat its stamp (rAF is
						// cold across the gap). No click listener: the camera reads.
						const observer = new ResizeObserver(() => loop.resize());
						observer.observe(element);
						const onVisibility = (): void => {
							if (document.visibilityState === "visible") {
								loop.frame(clock.now());
							}
						};
						document.addEventListener("visibilitychange", onVisibility);

						// A paused historical render stops the loop; a resumed live
						// view restarts it. The fiber is interrupted at release.
						const viewStateFiber = Effect.runFork(
							Stream.runForEach(viewStateChanges, (viewState) =>
								Effect.sync(() => {
									if (viewState === "Paused") loop.stop();
									else loop.start();
								}),
							),
						);

						loop.start();
						return {
							viewStateFiber,
							cleanup: (): void => {
								loop.stop();
								observer.disconnect();
								document.removeEventListener("visibilitychange", onVisibility);
								canvas.remove();
							},
						};
					}),
					(resource) =>
						Effect.gen(function* () {
							yield* Fiber.interrupt(resource.viewStateFiber);
							resource.cleanup();
						}),
				),
			),
	});
