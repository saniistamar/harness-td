// The rolling per-minute credit inflow, ported from the web's feed
// (024 D11): gains only over a window, null until the window holds two
// samples. One tracker per player (027 D6: purses are per player); the
// daemon samples on every `worlds` row.

const SAMPLE_MS = 1000;
const WINDOW_MS = 60_000;

interface Sample {
	readonly t: number;
	readonly resource: number;
	readonly gain: number;
}

export class IncomeTracker {
	private readonly samples: Array<Sample> = [];
	private lastSampledAt: number | undefined = undefined;

	reset(): void {
		this.samples.length = 0;
		this.lastSampledAt = undefined;
	}

	sample(resource: number, now: number): void {
		if (
			this.lastSampledAt === undefined ||
			now - this.lastSampledAt >= SAMPLE_MS
		) {
			const prev = this.samples[this.samples.length - 1];
			const gain =
				prev === undefined ? 0 : Math.max(0, resource - prev.resource);
			this.samples.push({ t: now, resource, gain });
			this.lastSampledAt = now;
		}
		while (
			this.samples.length > 1 &&
			now - (this.samples[0]?.t ?? 0) > WINDOW_MS
		) {
			this.samples.shift();
		}
	}

	perMinute(): number | null {
		const first = this.samples[0];
		const last = this.samples[this.samples.length - 1];
		if (first === undefined || last === undefined) return null;
		const dtMin = (last.t - first.t) / 60_000;
		if (dtMin <= 0) return null;
		let gains = 0;
		for (const sample of this.samples) gains += sample.gain;
		return Math.round(gains / dtMin);
	}
}

/** One tracker per player (027 D6): the daemon samples every seat's
 *  purse on each `worlds` row and answers `/state` with the reader's own
 *  window. */
export class Income {
	private readonly trackers = new Map<number, IncomeTracker>();

	reset(): void {
		for (const tracker of this.trackers.values()) tracker.reset();
	}

	sample(playerId: number, credits: number, now: number): void {
		let tracker = this.trackers.get(playerId);
		if (tracker === undefined) {
			tracker = new IncomeTracker();
			this.trackers.set(playerId, tracker);
		}
		tracker.sample(credits, now);
	}

	perMinute(playerId: number): number | null {
		return this.trackers.get(playerId)?.perMinute() ?? null;
	}
}
