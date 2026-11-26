// The injected clock (008 P5.1). The game database imports no DOM, so the
// system clock reads `performance.now()` — a Web API that exists in every
// environment the tree runs in (browser, happy-dom) — and every consumer
// that needs a different time injects a Clock instead (008 D12).
//
// The contract: a Clock's readings ARE the database's time origin. Every
// stamp the store carries — the motion windows, the events' `at`, the stale
// gate's `lastWorldAtMs` — is one of its readings, and every consumer that
// compares against those stamps must read the same clock instance. A
// different clock is a different timeline.

/** A frame-clock millisecond: a type-level brand over `number`. TinyBase
 *  cells stay plain numbers; the brand exists only in the tree's signatures,
 *  so a raw wall-clock number cannot masquerade as a frame time. */
export type FrameMs = number & { readonly __frameMs: never };

/** Lift a plain millisecond number into the brand (test seams, boundaries). */
export const frameMs = (n: number): FrameMs => n as FrameMs;

export interface Clock {
	now(): FrameMs;
}

export const systemClock: Clock = {
	now: () => performance.now() as FrameMs,
};
