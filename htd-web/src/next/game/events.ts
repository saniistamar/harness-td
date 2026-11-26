// The event ring's read side (008 P5.4): `since(cursor)` walks the ring
// forward from a sequence cursor, `latestSeq` mints the next cursor. The
// ring is capped at write (db/store), so a lagging cursor simply misses
// what fell off — kept for the wave, not forever.

import { EVENTS } from "../tokens";
import { type GameStore, getEventSeq, readEvent } from "./db/store";
import type { EventRow } from "./schema";

export type GameEvent = EventRow;

/** Every event with a sequence greater than `cursor`, oldest first. A
 *  cursor older than the ring's floor clamps to it — the walk never re-reads
 *  what the write-time cap has already shed. */
export function since(db: GameStore, cursor: number): GameEvent[] {
	const latest = getEventSeq(db);
	const events: GameEvent[] = [];
	for (
		let seq = Math.max(cursor + 1, latest - EVENTS.ringCap + 1);
		seq <= latest;
		seq += 1
	) {
		const event = readEvent(db, seq);
		if (event !== null) events.push(event);
	}
	return events;
}

/** The sequence to continue from. */
export function latestSeq(db: GameStore): number {
	return getEventSeq(db);
}
