// The arena process (008 P8.2): a Mount.defineStream whose frame loop runs
// inside the mount's scope. It owns the canvas, the viewport, the frame
// delta clamp, the resize with the device pixel ratio, and the pause on
// hidden. Each frame it renders through `render.ts` (whose `renderFrame`
// runs the pure `advance` D6 step). It never
// writes the store (R8: the handlers are the only writers). It emits
// `ClickedRing` while placement is armed, and — R4 — it supervises itself:
// a frame defect is caught inside the mount, one `ProcessDied` message is
// emitted, the loop ends, no auto-restart.
//
// The downward channel (R7) is the queue the stream consumes: bindArena-
// Channel hands armed/cleared commands over; the loop drains one per
// frame. The stream also watches the view state: a Paused historical
// render stops the loop; the resumed live view restarts it.
//
// This module is the shared arena lib (019 P8.1): it imports no shell, no
// app message union. Hosts bind both through `ArenaMountBindings` — the
// product's bindings live in `mounts.ts`, the dev arena showcase hands
// its own.

import { Effect, Fiber, Queue, type Schema, Stream } from "effect";
import { defineStream } from "foldkit/mount";
import type { CallableTaggedStruct } from "foldkit/schema";
import type { Clock, FrameMs } from "../game/db/clock";
import {
	type GameStore,
	readModules,
	readMotionRows,
	readProjectiles,
} from "../game/db/store";
import { latestSeq, since } from "../game/events";
import { type Frame, renderFrame } from "../game/projections/frame";
import { moduleKey, projectileKey } from "../game/schema";
import { type Bearing, bearingAt } from "../game/views/motion";
import type { Module } from "../module_bindings/types";
import { ARENA, RUST, FX as Tokens } from "../tokens";
import { type ArenaCommand, bindArenaChannel } from "./channel";
import { createFx, FX_PROFILES, type Fx } from "./fx/fx";
import { createSprites } from "./fx/sprites";
import { paint } from "./render";
import { makeViewport, toWorld, type Viewport } from "./viewport";

/** The upward contract every arena mount carries, structurally: the ring
 *  click while placement is armed and the death report (R4). Host apps bind
 *  their own message constructors of these exact tags through
 *  `ArenaMountBindings` — the lib never imports an app's message union. */
export type ArenaEmit =
	| { readonly _tag: "ClickedRing"; readonly angle: number }
	| { readonly _tag: "ProcessDied"; readonly name: string };

/** The clickable and death-report constructors, structurally (foldkit
 *  callable tagged structs). */
type ClickedCtor = CallableTaggedStruct<
	"ClickedRing",
	{
		angle: typeof Schema.Number;
	}
>;
type DiedCtor = CallableTaggedStruct<
	"ProcessDied",
	{
		name: typeof Schema.String;
	}
>;

/** The arena's paint profiles (008 P9): the stage's full tarmac and the
 *  workspace miniature's compact one — same glyph contract, dropped FX
 *  layers. */
export type ArenaProfile = "stage" | "compact";

// ---- the frame-cost probe (P8.4) ----
//
// The frame-cost probe (P8.4): the capture reads this ring from the page.
// Recording is gated on DEV — a production frame allocates nothing; the
// ring is capped by token.

declare global {
	interface Window {
		__htdPerf?: { frames: number[]; compact: number[] };
		__htdPerfSeed?: number;
		__htdClosing?: number;
	}
}

const recordProbe = (durationMs: number, profile: ArenaProfile): void => {
	if (!import.meta.env.DEV) return;
	if (typeof window === "undefined") return;
	if (window.__htdPerf === undefined)
		window.__htdPerf = { frames: [], compact: [] };
	const probe = window.__htdPerf;
	probe.frames.push(durationMs);
	if (probe.frames.length > Tokens.perfSampleCap) probe.frames.shift();
	if (profile === "compact") {
		probe.compact.push(durationMs);
		if (probe.compact.length > Tokens.perfSampleCap) probe.compact.shift();
	}
};

/** The closing probe (re-sit round 5, self-enforcing): the count of
 *  hostiles the frame renders INSIDE the final-approach ring at a bearing
 *  speed at or above the closing gate — the capture asserts it so a
 *  frozen field can never photograph a pass. DEV-only. */
const recordClosingProbe = (
	frame: Frame,
	bearings: ReadonlyMap<string, Bearing>,
): void => {
	if (!import.meta.env.DEV) return;
	if (typeof window === "undefined") return;
	let closing = 0;
	for (const entity of frame.entities) {
		if (entity.kind !== "enemy") continue;
		if (
			entity.x * entity.x + entity.y * entity.y >
			Tokens.enemyTrail.ring * Tokens.enemyTrail.ring
		)
			continue;
		const bearing = bearings.get(entity.key);
		if (bearing !== undefined && bearing.speed >= Tokens.closing.minSpeed)
			closing += 1;
	}
	window.__htdClosing = closing;
};

/** The module program state (the roster's rule: staged outranks live, an
 *  idle module announces itself). */
const programOf = (m: Module): "live" | "staged" | "idle" =>
	m.pendingJson.length > 0
		? "staged"
		: m.programJson.length > 0
			? "live"
			: "idle";

/** The world reads the painter needs beyond the frame projection: the
 *  tower's integrity and the module states. The spawn-pressure read
 *  retired with the spawn timer (019 P6.1) — the rim pool paints at its
 *  base alpha, and the wave's timing reads on the board's slot marks. */
interface WorldState {
	readonly integrity: number;
	readonly modules: ReadonlyArray<Module>;
}

const readWorldState = (db: GameStore): WorldState => {
	const world = readWorldRow(db);
	return {
		integrity: world?.integrity ?? RUST.integrityMax,
		modules: readModules(db),
	};
};

// ---- the frame loop, factored for tests (P8.5: the resume beat) ----

/** The loop's environment, injected so tests drive frames without a
 *  browser: the rAF pair, the visibility and reduced-motion seams, the
 *  canvas context, and the downward queue's drain. Generic in the host's
 *  emit message (the two arena tags above): the product passes its
 *  `Message` union, a dev showcase its own. */
export interface LoopDeps<E = ArenaEmit> {
	readonly db: GameStore;
	/** The process name the death report carries (008 P9: the loop is
	 *  shared by the stage and the miniature factories). */
	readonly processName: string;
	readonly clock: Clock;
	readonly requestFrame: (callback: (t: number) => void) => unknown;
	readonly cancelFrame: (handle: unknown) => void;
	readonly hidden: () => boolean;
	readonly reduced: () => boolean;
	readonly size: () => { width: number; height: number };
	readonly dpr: () => number;
	readonly ctx: CanvasRenderingContext2D | null;
	readonly canvas: HTMLCanvasElement;
	/** Drain the downward queue (armed/cleared); undefined when empty. */
	readonly inboundDrain: () => ArenaCommand | undefined;
	/** The death report's constructor — the loop owns when it dies. */
	readonly died: (name: string) => E;
	/** The upward channel: mount messages (ClickedRing, ProcessDied). */
	readonly emit: (message: E) => void;
}

export interface ArenaLoop {
	readonly start: () => void;
	readonly stop: () => void;
	/** One frame at an explicit frame-clock stamp — the rAF wrapper passes
	 *  the clock's reading; tests pass synthetic stamps. */
	readonly frame: (now: FrameMs) => void;
	/** The resize path: re-measure the element, apply the device pixel
	 *  ratio to the canvas backing store. */
	readonly resize: () => void;
	/** The click path: the click's angle from the tower in radians, or null
	 *  when placement is not armed (W12: the guide ring gates the click). */
	readonly click: (clientX: number, clientY: number) => number | null;
	/** The FX composer — the tests' window into the stage state. */
	readonly fx: Fx;
}

export const createArenaLoop = <E = ArenaEmit>(
	deps: LoopDeps<E>,
	profile: ArenaProfile,
): ArenaLoop => {
	const sprites = createSprites();
	const fx = createFx(
		() => readModules(deps.db),
		deps.reduced,
		FX_PROFILES[profile],
	);
	let vp: Viewport = makeViewport(1, 1);
	let lastNow: FrameMs | null = null;
	let running = false;
	let died = false;
	let rafHandle: unknown = null;
	let cursor = latestSeq(deps.db);
	// The channel's armed state drives the showcase's ring click; the
	// read-only watch never arms it (024 D7: no placement guide).
	let placing = false;
	// The one fade-in (008 R15a): the canvas mounts at opacity 0; the
	// first painted frame flips it once and the token's transition does
	// the rest — both profiles, never per frame.
	let painted = false;

	const resize = (): void => {
		const { width, height } = deps.size();
		const dpr = deps.dpr();
		deps.canvas.width = Math.max(1, Math.round(width * dpr));
		deps.canvas.height = Math.max(1, Math.round(height * dpr));
		vp = makeViewport(width, height);
	};

	const tick = (): void => {
		if (!running || died) return;
		// One live handle, ever: browsers park a queued rAF callback through
		// hide, so the visibilitychange resume's synchronous frame must
		// cancel it before scheduling — otherwise every restore doubles the
		// steady-state drivers, +1 per cycle, unbounded (008 P8.6 retune 1).
		if (rafHandle !== null) deps.cancelFrame(rafHandle);
		rafHandle = deps.requestFrame(() => frame(deps.clock.now()));
	};

	const frame = (now: FrameMs): void => {
		if (!running || died) return;
		try {
			// Pause on hidden: hold the stamp, skip the work; the resume beat
			// (below) owns the return, so the gap is never replayed.
			if (deps.hidden()) {
				lastNow = now;
				tick();
				return;
			}
			// The frame delta clamp: a stall — a tab restore, a long GC —
			// advances the stage by at most the resume token.
			const gap = lastNow === null ? 0 : now - lastNow;
			lastNow = now;

			// The downward channel (R7): the queue drains per frame.
			const command = deps.inboundDrain();
			if (command !== undefined) placing = command.tag === "armed";

			// The world: the projection owns the advance (renderFrame runs
			// the pure D6 step internally — a separate advance call built the
			// positions Map twice per frame; P8.6 retune 2).
			const t0 = deps.clock.now();
			const projection = renderFrame(deps.db, now);
			const world = readWorldState(deps.db);

			// Bearings: the segment direction and speed per entity — the
			// nose tick, its closing gate, and the approach trail read them.
			const bearings = new Map<string, Bearing>();
			for (const [key, row] of readMotionRows(deps.db)) {
				bearings.set(key, bearingAt(row, now));
			}
			recordClosingProbe(projection, bearings);

			// The ring: the events since the cursor are the only FX source
			// (W8/R5 — no FX for events that never shipped).
			const events = since(deps.db, cursor);
			cursor = latestSeq(deps.db);

			// FX: observe the frame, ingest the events, sample, step. The
			// frame delta clamp bounds what the gap may decay (the resume
			// beat: a hidden tab's pause does not drain the stage).
			fx.observeFrame(projection, now);
			const velocities = new Map<string, { vx: number; vy: number }>();
			for (const p of readProjectiles(deps.db)) {
				// The frame joins projectiles by their entity key — the
				// velocity map must use the same key or every lookup misses
				// (008 P8.6 retune 4).
				velocities.set(projectileKey(p.id), { vx: p.vx, vy: p.vy });
			}
			fx.ingestEvents(events, projection, velocities, now);
			fx.sampleOccupancy(now, Math.min(gap, Tokens.resume.clampMs));
			fx.step(now);

			const ctx = deps.ctx;
			if (ctx !== null) {
				ctx.setTransform(deps.dpr(), 0, 0, deps.dpr(), 0, 0);
				paint(ctx, sprites, fx, {
					vp,
					frame: projection,
					integrity: world.integrity,
					bearings,
					modules: world.modules.map((m) => ({
						key: moduleKey(m.id),
						program: programOf(m),
						heading: m.heading,
						weapon: m.frameWeapon,
					})),
					reduced: deps.reduced(),
					now,
					profile,
				});
				if (!painted) {
					painted = true;
					deps.canvas.style.opacity = "1";
				}
			}
			recordProbe(deps.clock.now() - t0, profile);
		} catch (error) {
			// R4: the mount supervises its own loop — one death report, the
			// loop ends, no auto-restart. Reload is the remedy.
			died = true;
			stop();
			console.error("[arena] the frame loop died", error);
			deps.emit(deps.died(deps.processName));
			return;
		}
		tick();
	};

	const start = (): void => {
		if (running || died) return;
		running = true;
		resize();
		tick();
	};

	const stop = (): void => {
		running = false;
		if (rafHandle !== null) {
			deps.cancelFrame(rafHandle);
			rafHandle = null;
		}
	};

	const click = (clientX: number, clientY: number): number | null => {
		// A dead (or paused) loop's canvas is frozen: it emits nothing
		// (008 P8.6 retune 3).
		if (!placing || died || !running) return null;
		const rect = deps.canvas.getBoundingClientRect();
		const world = toWorld(vp, clientX - rect.left, clientY - rect.top);
		return Math.atan2(world.y, world.x);
	};

	return { start, stop, frame, resize, click, fx };
};

// The arena's world reads (the encoded row shapes).

interface WorldCells {
	readonly integrity: number;
}

const readWorldRow = (db: GameStore): WorldCells | null =>
	db.store.hasRow("worlds", "world")
		? (db.store.getRow("worlds", "world") as unknown as WorldCells)
		: null;

// ---- the mounts ----

/** The host bindings every arena mount needs: the created-once game
 *  database service (the borrow seam, R8/P8 — the product hands
 *  `borrowGameDb`, a dev showcase hands its own) and the host's two
 *  message constructors of the arena's tags. */
export interface ArenaMountBindings {
	readonly borrow: () => { readonly db: GameStore; readonly clock: Clock };
	readonly clicked: ClickedCtor;
	readonly died: DiedCtor;
}

/** The one arena mount factory, parameterized by process name, profile
 *  and host bindings (008 P9; the bindings seam is 019 P8.1): the stage's
 *  full tarmac and the workspace miniature are the same stream — canvas
 *  and loop live and die with the element (the stream's scope); the
 *  view-state stream pauses the loop for historical renders. */
export const arenaMount = (
	processName: string,
	profile: ArenaProfile,
	bindings: ArenaMountBindings,
) =>
	defineStream(processName, {
		messages: [bindings.clicked, bindings.died],
		execute: ({ element, viewStateChanges }) =>
			Stream.callback<ArenaEmit>((queue) =>
				Effect.acquireRelease(
					Effect.sync(() => {
						const { db, clock } = bindings.borrow();

						// The canvas: owned by the mount, sized to its element.
						const canvas = document.createElement("canvas");
						canvas.style.display = "block";
						canvas.style.width = "100%";
						canvas.style.height = "100%";
						// The one fade-in (008 R15a): opacity 0 at mount, flipped
						// to 1 on the first painted frame — the token's transition
						// carries the beat, both profiles.
						canvas.style.opacity = "0";
						canvas.style.transition = `opacity ${ARENA.fadeInMs}ms ease`;
						element.appendChild(canvas);
						const ctx = canvas.getContext("2d");

						// The downward channel (R7): the queue the loop drains.
						const inbound: ArenaCommand[] = [];
						const unbind = bindArenaChannel(element, (command) => {
							inbound.push(command);
						});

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
								inboundDrain: () => inbound.shift(),
								died: (name) => bindings.died({ name }),
								emit: (message) => Queue.offerUnsafe(queue, message),
							},
							profile,
						);

						// Clicks: the click's angle, emitted only while armed (W12).
						const onClick = (event: MouseEvent): void => {
							const angle = loop.click(event.clientX, event.clientY);
							if (angle !== null) {
								Queue.offerUnsafe(queue, bindings.clicked({ angle }));
							}
						};
						canvas.addEventListener("click", onClick);

						// Resize with the device pixel ratio; the manual resume frame
						// on visible gives the resume beat its stamp (rAF is cold
						// across the gap, so the first frame is driven here).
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
								canvas.removeEventListener("click", onClick);
								unbind();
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
