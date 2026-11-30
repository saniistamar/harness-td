// The party plan: how many sprites a roster needs, whether the org has
// room, and whether the free plan's three-sprite ceiling can hold it.
// Pure functions so the host can refuse before it touches a sprite.

export const MAX_PLAYERS = 6;
export const FREE_PLAN_SPRITES = 3;

export interface PartyFit {
	readonly players: number;
	readonly needed: number;
	readonly limit?: number;
	readonly available?: number;
	readonly others: readonly string[];
}

export function seatNames(players: number, raw?: string): string[] {
	const names = raw
		? raw
				.split(",")
				.map((name) => name.trim())
				.filter((name) => name.length > 0)
		: Array.from({ length: players }, (_, index) => `Player ${index + 1}`);
	if (names.length !== players) {
		throw new Error(`--names has ${names.length} names for ${players} players`);
	}
	if (new Set(names).size !== names.length) {
		throw new Error("player names must be unique");
	}
	return names;
}

/** The largest roster the org can hold, leaving one sprite for the world. */
export function maxPlayersFor(limit?: number): number {
	if (limit === undefined) return MAX_PLAYERS;
	return Math.max(0, Math.min(MAX_PLAYERS, limit - 1));
}

/**
 * Free slots after the exact game set is removed. `total` is every sprite
 * in the org; `gameCount` is the subset the reset will delete. Non-game
 * sprites stay and cannot be counted on.
 */
export function availableSlots(
	limit: number | undefined,
	total: number,
	gameCount: number,
): number | undefined {
	if (limit === undefined) return undefined;
	return limit - Math.max(0, total - gameCount);
}

export function freePlanLine(): string {
	return `The free Sprites plan allows ${FREE_PLAN_SPRITES} sprites: 1 world + 2 players.`;
}

/**
 * The refusal, or null. The message names the numbers and the way out so
 * the host never deletes an old game for a roster that cannot fit.
 */
export function fitProblem(fit: PartyFit): string | null {
	if (
		!Number.isInteger(fit.players) ||
		fit.players < 1 ||
		fit.players > MAX_PLAYERS
	) {
		return `The player count must be an integer from 1 to ${MAX_PLAYERS}.`;
	}
	const limit = fit.limit;
	if (limit === undefined) {
		return null;
	}

	const capacity = fit.available ?? limit;
	if (fit.needed > capacity) {
		const others =
			fit.others.length === 0
				? ""
				: ` ${fit.others.length} other sprite${fit.others.length === 1 ? "" : "s"} (${fit.others.join(", ")}) ${fit.others.length === 1 ? "is" : "are"} already using slots.`;
		return [
			`This party needs ${fit.needed} sprites: 1 world + ${fit.players} player${fit.players === 1 ? "" : "s"}.`,
			`Your Sprites organization allows ${limit} active/warm sprites.${others}`,
			`${freePlanLine()} Choose fewer players, free the other sprites, or use a paid plan.`,
		].join("\n");
	}

	return null;
}
