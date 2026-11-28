// The boss pool, resolved from the Rust-emitted snapshot (027 R35): the
// tint and the magnitude are data, never a TS constant. The magnitude is
// a curve of the boss tier — `base + growth × (tier − 1)`, tier 1 at the
// first boss wave (027 R21), the mirror of content/mod.rs `BossCurve::at`.

import snapshot from "../rust_snapshot.json";

export interface BossCurve {
	readonly base: number;
	readonly growth: number;
}

export interface BossEntry {
	readonly kind: string;
	/** The resisted family — the resist entry only. */
	readonly family?: string;
	readonly magnitude: BossCurve;
	/** The carrier's tint, `#rrggbb` (027 R34). */
	readonly tint: string;
}

const POOL = snapshot.bossPool as ReadonlyArray<BossEntry>;

/** The boss cadence: every tenth wave (027 D9). */
export const BOSS_WAVE_EVERY = snapshot.bossWaveEvery as number;

/** The pool entry behind a carrier's row index, or null on a plain body. */
export const bossAt = (index: number | null): BossEntry | null =>
	index === null ? null : (POOL[index] ?? null);

/** The boss tier a wave resolves its magnitudes at (027 R21): 1 at the
 *  first boss wave, 0 off the cadence. */
export const bossTier = (wave: number): number =>
	wave > 0 && wave % BOSS_WAVE_EVERY === 0 ? wave / BOSS_WAVE_EVERY : 0;

/** The curve's magnitude at a tier (027 R21). */
export const bossMagnitudeAt = (entry: BossEntry, tier: number): number =>
	entry.magnitude.base + entry.magnitude.growth * Math.max(0, tier - 1);

/** The buff's words (027 D9): what the carrier carries, in the sim's
 *  units — the click names it. */
export const bossBuffText = (entry: BossEntry, wave: number): string => {
	const tier = bossTier(wave);
	const magnitude = bossMagnitudeAt(entry, tier);
	if (entry.kind === "hp") return `extra health +${magnitude}%`;
	if (entry.kind === "armour") return `armour ${magnitude}`;
	return `resist ${entry.family} ${magnitude}%`;
};
