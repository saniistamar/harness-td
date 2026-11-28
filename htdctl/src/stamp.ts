// The stamp (024 D1): every output ends with the world's time and the
// read's age. `tick` is the world row's counter; the clock is
// `(tick − run_start_tick) × 50 ms`; the age is the time since the cache
// last received a `worlds` row. The tone word reports what the daemon knows:
// `paused` when the service's own `last_tick_at` is over a second old (a
// frozen world is not a frozen wire), `stale` past 1 s, `slept` past 10 s,
// `reconnected` when the daemon rebuilt its connection in the last 5 s.

export const TICK_MS = 50;

export type Tone = "paused" | "slept" | "stale" | "reconnected";

export interface StampInput {
	readonly tick: number;
	readonly runStartTick: number;
	/** Wall clock at the read, ms. */
	readonly now: number;
	/** When the cache last received a `worlds` row, ms. */
	readonly lastWorldAt: number;
	/** When the tick counter last changed, ms. */
	readonly lastTickChangeAt: number;
	/** The service's `last_tick_at` age, ms (-1 when unknown). */
	readonly tickAgeMs: number;
	readonly reconnected: boolean;
}

export interface Stamp {
	readonly tick: number;
	readonly clock: string;
	/** -1 = no `worlds` row has arrived yet. */
	readonly ageMs: number;
	readonly tone: Tone | null;
}

export function clockText(tick: number, runStartTick: number): string {
	const secs = Math.max(
		0,
		Math.floor(((tick - runStartTick) * TICK_MS) / 1000),
	);
	const h = Math.floor(secs / 3600);
	const m = Math.floor((secs % 3600) / 60);
	const s = secs % 60;
	const mm = String(m).padStart(2, "0");
	const ss = String(s).padStart(2, "0");
	return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function ageText(ageMs: number): string {
	if (ageMs < 1000) return `${Math.max(0, ageMs / 1000).toFixed(1)}s`;
	if (ageMs < 60_000) return `${Math.floor(ageMs / 1000)}s`;
	const m = Math.floor(ageMs / 60_000);
	const s = Math.floor((ageMs % 60_000) / 1000);
	return `${m}m ${String(s).padStart(2, "0")}s`;
}

export function stampOf(input: StampInput): Stamp {
	const ageMs =
		input.lastWorldAt === 0 ? -1 : Math.max(0, input.now - input.lastWorldAt);
	let tone: Tone | null = null;
	if (input.reconnected) tone = "reconnected";
	else if (ageMs >= 10_000) tone = "slept";
	else if (input.tickAgeMs >= 1000) tone = "paused";
	else if (ageMs >= 1000) tone = "stale";
	return {
		tick: input.tick,
		clock: clockText(input.tick, input.runStartTick),
		ageMs,
		tone,
	};
}

export function stampLine(stamp: Stamp): string {
	if (stamp.ageMs < 0) {
		return `tick ${stamp.tick} · ${stamp.clock} · no read`;
	}
	const age = `${ageText(stamp.ageMs)} ago`;
	return stamp.tone === null
		? `tick ${stamp.tick} · ${stamp.clock} · ${age}`
		: `tick ${stamp.tick} · ${stamp.clock} · ${age} · ${stamp.tone}`;
}
