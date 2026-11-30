// The arena process (008 P8.2): a Mount.defineStream whose frame loop runs
// inside the mount's scope. It owns the canvas, the viewport, the frame
// delta clamp, the resize with the device pixel ratio, and the pause on
// hidden. Each frame it renders through `render.ts` (whose `renderFrame`
// runs the pure `advance` D6 step). It never
// writes the store (R8: the handlers are the only writers). It emits a
// selection pick (027 R7) for a click on a Tower or an enemy, and — R4 —
// it supervises itself: a frame defect is caught inside the mount, one
// `ProcessDied` message is emitted, the loop ends, no auto-restart.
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
	readMotionRows,
	readPlayers,
	readProjectiles,
	readTowers,
} from "../game/db/store";
import { latestSeq, since } from "../game/events";
import { type Frame, renderFrame } from "../game/projections/frame";
import { type EventRow, projectileKey, towerKey } from "../game/schema";
import { readFeedRows } from "../game/db/store";
import { cosmeticsOf, fireNodesOf } from "../game/cosmetics";
import { type Bearing, bearingAt } from "../game/views/motion";
import type { Tower } from "../module_bindings/types";
import { ARENA, RUST, FX as Tokens } from "../tokens";
import { createFx, FX_PROFILES, type Fx } from "./fx/fx";
import { createSprites } from "./fx/sprites";
import { paint } from "./render";
import {
	makeViewport,
	toScreenX,
	toScreenY,
	toWorld,
	towerViewport,
	type Viewport,
} from "./viewport";

/** A click's pick (027 R7): the nearest Tower or enemy body under the
 *  cursor. The tower's u32 id fits a number; the enemy's u64 rides as its
 *  decimal string (the event ring's convention). */
export type ArenaPick =
	| { readonly kind: "tower"; readonly id: number }
	| { readonly kind: "enemy"; readonly id: string };

/** The upward contract every arena mount carries, structurally: the
 *  selection pick's two tags (027 R7) and the death report (R4). Host apps
 *  bind their own message constructors of these exact tags through
 *  `ArenaMountBindings` — the lib never imports an app's message union. */
export type ArenaEmit =
	| { readonly _tag: "SelectedTower"; readonly id: number }
	| { readonly _tag: "SelectedEnemy"; readonly id: string }
	| { readonly _tag: "ProcessDied"; readonly name: string };

type PickTowerCtor = CallableTaggedStruct<
	"SelectedTower",
	{
		id: typeof Schema.Number;
	}
>;
type PickEnemyCtor = CallableTaggedStruct<
	"SelectedEnemy",
	{
		id: typeof Schema.String;
	}
>;

/** The death report's constructor shape (R4) — the camera factory binds
 *  it too. */
export type DiedCtor = CallableTaggedStruct<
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

/** The tower program state (the roster's rule: staged outranks live, an
 *  idle tower announces itself). */
const programOf = (m: Tower): "live" | "staged" | "idle" =>
	m.pendingJson.length > 0
		? "staged"
		: m.programJson.length > 0
			? "live"
			: "idle";

/** The world reads the painter needs beyond the frame projection: the
 *  core's health and the tower states. The spawn-pressure read
 *  retired with the spawn timer (019 P6.1) — the rim pool paints at its
 *  base alpha, and the wave's timing reads on the board's slot marks. */
interface WorldState {
	readonly health: number;
	readonly towers: ReadonlyArray<Tower>;
}

const readWorldState = (db: GameStore): WorldState => {
	const world = readWorldRow(db);
	return {
		health: world?.health ?? RUST.healthMax,
		towers: readTowers(db),
	};
};

// ---- the frame loop, factored for tests (P8.5: the resume beat) ----

/** The loop's environment, injected so tests drive frames without a
 *  browser: the rAF pair, the visibility and reduced-motion seams, the
 *  canvas context, and the pick mapping. Generic in the host's emit
 *  message (the death report above): the product passes its `Message`
 *  union, a dev showcase its own. */
export interface LoopDeps<E = ArenaEmit> {
	readonly db: GameStore;
	readonly clock: Clock;
	readonly processName: string;
	readonly requestFrame: (callback: (t: number) => void) => unknown;
	readonly cancelFrame: (handle: unknown) => void;
	readonly hidden: () => boolean;
	readonly reduced: () => boolean;
	readonly size: () => { readonly width: number; readonly height: number };
	readonly dpr: () => number;
	readonly ctx: CanvasRenderingContext2D | null;
	readonly canvas: HTMLCanvasElement;
	/** The anchored-comment layer over the stage (null on the mini). */
	readonly notes?: HTMLElement | null;
	/** The fire beat seam (the host's cosmetic sound). */
	readonly fire?: ((sound: "bright" | "heavy") => void) | undefined;
	/** The camera override (027 D12): when present, every frame re-frames
	 *  the viewport on the returned world point — the zoomed Tower camera
	 *  rides the selected Tower as it moves. Absent (or null-answering,
	 *  no Tower to centre), the locked camera stands. */
	readonly camera?: () => { readonly x: number; readonly y: number } | null;
	/** The death report's constructor — the loop owns when it dies. */
	readonly died: (name: string) => E;
	/** The sound seam: the product binds its audio policy, the lib never
	 *  hears a cue. The loop hands over the batch off the event ring and
	 *  the frame's stamp — what that sounds like is the product's own
	 *  reading. */
	readonly sound?:
		| ((events: ReadonlyArray<EventRow>, now: FrameMs) => void)
		| undefined;
	/** The selection pick's constructor (027 R7): the loop owns when a
	 *  click lands on a body. The camera process picks nothing. */
	readonly picked?: (pick: ArenaPick) => E;
	/** The room's current pick, as a frame entity key (`tower:3`,
	 *  `enemy:9`): the canvas rings the body the viewer answers. The view
	 *  writes it to the mount element; the loop only reads. */
	readonly selected?: () => string | null;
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
	/** The click path (027 R7): the nearest Tower or enemy under the
	 *  cursor, or null when the click landed on nothing. */
	readonly click: (clientX: number, clientY: number) => ArenaPick | null;
	/** The FX composer — the tests' window into the stage state. */
	readonly fx: Fx;
}

export const createArenaLoop = <E = ArenaEmit>(
	deps: LoopDeps<E>,
	profile: ArenaProfile,
): ArenaLoop => {
	const sprites = createSprites();
	const fx = createFx(
		() => readTowers(deps.db),
		deps.reduced,
		FX_PROFILES[profile],
	);
	let vp: Viewport = makeViewport(1, 1);
	let lastWidth = 1;
	let lastHeight = 1;
	let lastNow: FrameMs | null = null;
	let running = false;
	let died = false;
	let rafHandle: unknown = null;
	let cursor = latestSeq(deps.db);
	// The last rendered frame (027 R7): the click pick reads the entities'
	// rendered positions off it — the same projection the painter drew.
	let lastFrame: Frame | null = null;
	// The fire beat: the node each tower ran last frame, so entering a
	// fire frame is one transition, not a per-tick retrigger.
	const lastFireNode = new Map<number, string>();
	// Anchored comments: when each row first became visible to this mount;
	// a note lives for NOTE_MS and then leaves the field.
	const noteSeen = new Map<number, number>();
	let lastNoteKey = "";
	const NOTE_MS = 6_000;
	const paintNotes = (now: FrameMs, vp: Viewport): void => {
		if (deps.notes === undefined || deps.notes === null) return;
		const rows = readFeedRows(deps.db);
		const live = new Set<number>();
		for (const row of rows) {
			if (row.anchorX === undefined || row.anchorY === undefined) continue;
			const text = row.note.length > 0 ? row.note : row.text;
			if (text.length === 0) continue;
			const id = Number(row.id);
			live.add(id);
			if (!noteSeen.has(id)) noteSeen.set(id, now);
		}
		for (const id of [...noteSeen.keys()]) {
			if (!live.has(id)) noteSeen.delete(id);
		}
		const shown = rows
			.filter((row) => {
				const at = noteSeen.get(Number(row.id));
				return (
					at !== undefined &&
					now - at < NOTE_MS &&
					row.anchorX !== undefined &&
					row.anchorY !== undefined
				);
			})
			.slice(-4);
		const key = shown
			.map((row) => `${row.id}:${(row.note?.length ?? 0) > 0 ? row.note : row.text}`)
			.join("|");
		if (key === lastNoteKey) {
			// Positions still follow the viewport (resize only).
			for (const note of deps.notes.querySelectorAll<HTMLElement>(".arena-note")) {
				const row = shown.find((r) => String(r.id) === note.dataset.noteId);
				if (row?.anchorX === undefined || row.anchorY === undefined) continue;
				note.style.left = `${toScreenX(vp, row.anchorX)}px`;
				note.style.top = `${toScreenY(vp, row.anchorY)}px`;
			}
			return;
		}
		lastNoteKey = key;
		deps.notes.textContent = "";
		for (const row of shown) {
			if (row.anchorX === undefined || row.anchorY === undefined) continue;
			const note = document.createElement("div");
			note.className = "arena-note";
			note.dataset.noteId = String(row.id);
			note.textContent = (row.note?.length ?? 0) > 0 ? (row.note ?? "") : row.text;
			note.style.left = `${toScreenX(vp, row.anchorX)}px`;
			note.style.top = `${toScreenY(vp, row.anchorY)}px`;
			deps.notes.append(note);
		}
	};
	// The one fade-in (008 R15a): the canvas mounts at opacity 0; the
	// first painted frame flips it once and the token's transition does
	// the rest — both profiles, never per frame.
	let painted = false;

	/** The viewport for the element's size: the locked camera, or — when
	 *  the host carries a camera (027 D12) — the frame on its world point.
	 *  Reads no DOM: the frame path calls it with the resize-remembered
	 *  size, so the camera rides its Tower without a per-frame layout
	 *  read. */
	const viewportFor = (width: number, height: number): Viewport => {
		if (deps.camera === undefined) return makeViewport(width, height);
		const at = deps.camera();
		return at === null
			? makeViewport(width, height)
			: towerViewport(width, height, at.x, at.y);
	};

	const resize = (): void => {
		const { width, height } = deps.size();
		const dpr = deps.dpr();
		deps.canvas.width = Math.max(1, Math.round(width * dpr));
		deps.canvas.height = Math.max(1, Math.round(height * dpr));
		lastWidth = width;
		lastHeight = height;
		vp = viewportFor(width, height);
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

			// The camera rides its point every frame (027 D12): the Tower
			// moves, the frame follows — no layout read, the resize-
			// remembered size re-frames.
			if (deps.camera !== undefined) vp = viewportFor(lastWidth, lastHeight);

			// The world: the projection owns the advance (renderFrame runs
			// the pure D6 step internally — a separate advance call built the
			// positions Map twice per frame; P8.6 retune 2).
			const t0 = deps.clock.now();
			const projection = renderFrame(deps.db, now);
			lastFrame = projection;
			const world = readWorldState(deps.db);
			// The roster: the towers' owner hues read here, per frame, off
			// the same snapshot the projection used (R46).
			const players = readPlayers(deps.db);
			for (const tower of world.towers) {
				const current = tower.currentNode;
				if (lastFireNode.get(tower.id) === current) continue;
				lastFireNode.set(tower.id, current);
				if (
					current.length > 0 &&
					fireNodesOf(tower.programJson).has(current)
				) {
					const cosmetics = cosmeticsOf(tower.programJson);
					if (cosmetics.sound !== "standard") {
						deps.fire?.(cosmetics.sound);
					}
				}
			}

			// Bearings: the segment direction and speed per entity — the
			// nose tick, its closing gate, and the approach trail read them.
			const bearings = new Map<string, Bearing>();
			for (const [key, row] of readMotionRows(deps.db)) {
				bearings.set(key, bearingAt(row, now));
			}
			recordClosingProbe(projection, bearings);
			paintNotes(now, vp);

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
			// The sound seam: the product reads the same batch and the same
			// stamp the FX read — the picture and the sound never disagree.
			deps.sound?.(events, now);
			fx.sampleOccupancy(now, Math.min(gap, Tokens.resume.clampMs));
			fx.step(now);

			const ctx = deps.ctx;
			if (ctx !== null) {
				ctx.setTransform(deps.dpr(), 0, 0, deps.dpr(), 0, 0);
				paint(ctx, sprites, fx, {
					vp,
					frame: projection,
					health: world.health,
					bearings,
					towers: world.towers.map((m) => {
						// The owner's minted hue (R46): the live plate's fill.
						const owner = players.find((p) => p.id === m.owner);
						return {
							key: towerKey(m.id),
							program: programOf(m),
							heading: m.heading,
							weapon: m.frameWeapon,
							colour: owner?.colour ?? null,
							cosmetics: cosmeticsOf(m.programJson),
						};
					}),
					reduced: deps.reduced(),
					now,
					profile,
					selected: deps.selected?.() ?? null,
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

	/** The grab radius in world units (027 R7): a comfortable target for
	 *  the room's TV distance, floor-checked against the body's own radius
	 *  in the pick. */
	const GRAB_UNITS = 30;

	const click = (clientX: number, clientY: number): ArenaPick | null => {
		// A dead (or paused) loop's canvas is frozen: it emits nothing
		// (008 P8.6 retune 3). No frame yet: nothing to pick.
		if (died || !running || lastFrame === null) return null;
		const rect = deps.canvas.getBoundingClientRect();
		const world = toWorld(vp, clientX - rect.left, clientY - rect.top);
		let best: { pick: ArenaPick; dist: number; towerBias: number } | null =
			null;
		for (const entity of lastFrame.entities) {
			if (entity.kind === "projectile") continue;
			const dx = entity.x - world.x;
			const dy = entity.y - world.y;
			const dist = Math.hypot(dx, dy);
			if (dist > Math.max(entity.glyph.radius, GRAB_UNITS)) continue;
			// Towers win ties: the defence's body out-ranks the attacker's
			// when both sit under the cursor.
			const towerBias = entity.kind === "tower" ? -0.5 : 0;
			if (best === null || dist + towerBias < best.dist + best.towerBias) {
				best = {
					pick:
						entity.kind === "tower"
							? { kind: "tower", id: Number(entity.key.split(":")[1]) }
							: { kind: "enemy", id: entity.key.split(":")[1] ?? "" },
					dist,
					towerBias,
				};
			}
		}
		return best === null ? null : best.pick;
	};

	return { start, stop, frame, resize, click, fx };
};

// The arena's world reads (the encoded row shapes).

interface WorldCells {
	readonly health: number;
}

const readWorldRow = (db: GameStore): WorldCells | null =>
	db.store.hasRow("worlds", "world")
		? (db.store.getRow("worlds", "world") as unknown as WorldCells)
		: null;

// ---- the mounts ----

/** The host bindings every arena mount needs: the created-once game
 *  database service (the borrow seam, R8/P8 — the product hands
 *  `borrowGameDb`, a dev showcase hands its own) and the host's message
 *  constructors — the selection pick's two tags (027 R7) and the death
 *  report (R4). */
export interface ArenaMountBindings {
	readonly borrow: () => { readonly db: GameStore; readonly clock: Clock };
	readonly pickedTower: PickTowerCtor;
	readonly pickedEnemy: PickEnemyCtor;
	readonly died: DiedCtor;
	/** The sound seam — the product binds its audio policy; the lib never
	 *  hears a cue. */
	readonly sound?:
		| ((events: ReadonlyArray<EventRow>, now: FrameMs) => void)
		| undefined;
	/** A Module's fire beat, by its cosmetic pack. The arena reports the
	 *  beat; the host names the cue. */
	readonly fire?: ((sound: "bright" | "heavy") => void) | undefined;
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
		messages: [bindings.pickedTower, bindings.pickedEnemy, bindings.died],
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
						const notes = document.createElement("div");
						notes.className = "arena-notes";
						notes.setAttribute("aria-live", "polite");
						element.appendChild(notes);
						const ctx = canvas.getContext("2d");

						/** The pick's host message (027 R7): a Tower selects its id,
						 *  an enemy its decimal string. */
						const pickMessage = (pick: ArenaPick): ArenaEmit =>
							pick.kind === "tower"
								? bindings.pickedTower({ id: pick.id })
								: bindings.pickedEnemy({ id: pick.id });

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
								notes: profile === "stage" ? notes : null,
								fire: bindings.fire,
								died: (name) => bindings.died({ name }),
								picked: pickMessage,
								sound: bindings.sound,
								selected: () => element.getAttribute("data-selected"),
								emit: (message) => Queue.offerUnsafe(queue, message),
							},
							profile,
						);

						// Clicks pick the nearest body (027 R7); a click on nothing
						// emits nothing — the selection stays.
						const onClick = (event: MouseEvent): void => {
							const pick = loop.click(event.clientX, event.clientY);
							if (pick !== null) {
								Queue.offerUnsafe(queue, pickMessage(pick));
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
								canvas.remove();
								notes.remove();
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
