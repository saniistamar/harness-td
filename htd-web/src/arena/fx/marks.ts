// The arena's marks and beats (008 P8.1 vocabulary): the kill mark (ring
// + cross), the leak beat (danger flash at the rim contact, the tower's
// ring pulsing danger, the tower pool dimming a beat, one rate-limited
// vignette kick), spawn pulses, and the hot-swap beat's per-module heat.
// Every beat is born from a ring event — the arena renders no FX for
// events that never shipped (W8, R5) — and every lifetime is a token.
// Reduced motion: marks render at their first-frame state and hold.

import { CURVES, FX as Tokens } from "../../tokens";

/** A kill or neutral mark: the carried ring + cross at the gone position. */
interface BurstMark {
	x: number;
	y: number;
	born: number;
	/** Neutral marks draw without light and without spray (the ambiguity
	 *  rule: an honest question mark beats a confident lie). */
	neutral: boolean;
}

/** A spawn pulse riding the rim outward. */
interface SpawnPulse {
	x: number;
	y: number;
	born: number;
}

export interface LeakBeat {
	/** The tower pool dims from the beat until this stamp. */
	readonly dimUntil: number;
	/** The tower ring pulses danger until this stamp. */
	readonly pulseUntil: number;
}

export interface Marks {
	/** Consume one burst of ring events. The classification (leak / kill /
	 *  neutral) is the composer's evidence read; the marks own the stage
	 *  state. */
	readonly ingest: (input: {
		readonly now: number;
		readonly kills: ReadonlyArray<{ x: number; y: number; neutral: boolean }>;
		readonly spawns: ReadonlyArray<{ x: number; y: number }>;
		readonly swaps: ReadonlyArray<{ key: string }>;
		readonly leak: boolean;
	}) => void;
	readonly step: (now: number) => void;
	/** Live kill marks, oldest first. */
	readonly bursts: () => ReadonlyArray<BurstMark>;
	readonly pulses: () => ReadonlyArray<SpawnPulse>;
	/** The hot-swap heat for a module key: 1 at the beat's first frame,
	 *  easing to 0 over the collapse token. Reduced motion gives one static
	 *  bright frame, then the static outline heat. */
	readonly swapHeat: (
		moduleKey: string,
		now: number,
		reduced: boolean,
	) => number;
	/** Whether a module swap beat is still on the stage (the static outline). */
	readonly swapping: (moduleKey: string, now: number) => boolean;
	/** The leak beat, if one is on the stage. */
	readonly leak: (now: number) => LeakBeat | null;
	/** The vignette kick alpha right now (rate-limited at the kick). */
	readonly kickAlpha: (now: number) => number;
	readonly clear: () => void;
}

export const createMarks = (): Marks => {
	const bursts: BurstMark[] = [];
	const pulses: SpawnPulse[] = [];
	const swaps = new Map<string, number>();
	let dimUntil: number = -1;
	let pulseUntil: number = -1;
	let lastKickAt: number = -Tokens.vignette.kickEveryMs;
	let kickAt: number = -1;

	return {
		ingest: ({ now, kills, spawns, swaps: swapKeys, leak }): void => {
			for (const kill of kills) {
				bursts.push({ x: kill.x, y: kill.y, born: now, neutral: kill.neutral });
			}
			for (const spawn of spawns) {
				pulses.push({ x: spawn.x, y: spawn.y, born: now });
			}
			for (const swap of swapKeys) {
				swaps.set(swap.key, now);
			}
			if (leak) {
				dimUntil = now + Tokens.leak.dimMs;
				pulseUntil = now + Tokens.leak.pulseMs;
				// One clamped pulse: a burst of leaks reads as one alarm.
				if (now - lastKickAt >= Tokens.vignette.kickEveryMs) {
					lastKickAt = now;
					kickAt = now;
				}
			}
		},
		step: (now: number): void => {
			while (
				bursts.length > 0 &&
				now - (bursts[0]?.born ?? now) >= Tokens.burst.ms
			) {
				bursts.shift();
			}
			while (
				pulses.length > 0 &&
				now - (pulses[0]?.born ?? now) >= Tokens.spawnPulse.ms
			) {
				pulses.shift();
			}
			for (const [key, at] of swaps) {
				if (now - at >= Tokens.swap.collapseMs) swaps.delete(key);
			}
		},
		bursts: () => bursts,
		pulses: () => pulses,
		swapHeat: (moduleKey: string, now: number, reduced: boolean): number => {
			const at = swaps.get(moduleKey);
			if (at === undefined) return 0;
			const age = now - at;
			if (reduced) return age <= Tokens.resume.clampMs ? 1 : 0;
			if (age >= Tokens.swap.collapseMs) return 0;
			return 1 - CURVES.out(age / Tokens.swap.collapseMs);
		},
		swapping: (moduleKey: string, now: number): boolean => {
			const at = swaps.get(moduleKey);
			return at !== undefined && now - at < Tokens.swap.collapseMs;
		},
		leak: (now: number): LeakBeat | null => {
			if (now >= dimUntil && now >= pulseUntil) return null;
			return { dimUntil, pulseUntil };
		},
		kickAlpha: (now: number): number => {
			if (kickAt < 0) return 0;
			const age = now - kickAt;
			if (age < 0 || age >= Tokens.vignette.kickMs) return 0;
			return (
				Tokens.vignette.kickAlpha * CURVES.out(age / Tokens.vignette.kickMs)
			);
		},
		clear: (): void => {
			bursts.length = 0;
			pulses.length = 0;
			swaps.clear();
			dimUntil = -1;
			pulseUntil = -1;
			kickAt = -1;
		},
	};
};
