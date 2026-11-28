// The change feed's R9 contracts (008 P6.2): one message per qualifying
// transaction — summary plus the events since the cursor — with empty and
// rolled-back transactions filtered, and a listener throw caught and counted
// instead of escaping into the burst close. The counted burst is the
// stale plate's proof: the burst is dropped, no summary ships, and the
// plate keeps its current health.

import { Identity } from "spacetimedb";
import { describe, expect, test } from "vitest";

import { createGameStore } from "../game/db/store";
import { createHandlers } from "../game/handlers";
import {
	enemy,
	flush,
	towerRow,
	scriptedClock,
	worldRow,
} from "../game/testing/rows";
import type { Message as ShellMessage } from "../message";
import { createChangeListener } from "./changes";

function rig(
	offer?: (message: ShellMessage) => void,
	readFeedCursor: () => number = () => 0,
) {
	const db = createGameStore();
	const { clock, set } = scriptedClock();
	let cursor = 0;
	const offers: Array<ShellMessage> = [];
	const changes = createChangeListener(
		db,
		clock,
		() => cursor,
		offer ??
			((message) => {
				offers.push(message);
			}),
		readFeedCursor,
	);
	db.store.addDidFinishTransactionListener(changes.listener);
	return {
		db,
		h: createHandlers(db, clock),
		set,
		offers,
		changes,
		setCursor: (next: number) => {
			cursor = next;
		},
	};
}

/** The nth offer's summary, if that offer was a game change. */
function summaryOf(offers: Array<ShellMessage>, i: number) {
	const message = offers[i];
	return message?._tag === "GotGameChange" ? message.summary : undefined;
}

describe("the change feed", () => {
	test("a live burst ships one message with the summary and events since the cursor", async () => {
		const r = rig();
		r.h.markApplied();
		r.set(100);
		r.h.world(worldRow(1));
		await flush();
		expect(r.offers).toHaveLength(1);
		const first = r.offers[0];
		expect(first?._tag).toBe("GotGameChange");
		expect(first?._tag === "GotGameChange" && first.summary.wave).toBe(1);
		expect(
			first?._tag === "GotGameChange" && first.summary.counters.resource,
		).toBe(30);

		r.set(150);
		r.h.enemyUpserted(enemy(1, 10, 10));
		r.h.enemyDeleted(enemy(1, 10, 10));
		await flush();
		expect(r.offers).toHaveLength(2);
		const second = r.offers[1];
		// The close appends the burst's gone-events before its pending
		// events, so the spawn of a burst-local enemy rides beside its death.
		expect(second?._tag === "GotGameChange" && second.events).toHaveLength(2);
		expect(second?._tag === "GotGameChange" && second.events[0]?.kind).toBe(
			"gone",
		);
	});

	test("a same-tick feed fold re-ships the row past the cursor", async () => {
		const r = rig(undefined, () => 1);
		r.h.markApplied();
		const row = {
			id: 1n,
			identity: Identity.zero(),
			tick: 5n,
			kind: "leak",
			text: "1 leaked",
		};
		r.h.feedInserted(row);
		await flush();
		const first = r.offers.at(-1);
		expect(
			first?._tag === "GotGameChange" ? first.feed?.[0]?.text : undefined,
		).toBe("1 leaked");
		r.h.feedInserted({ ...row, text: "1 leaked · 2 leaked" });
		await flush();
		const second = r.offers.at(-1);
		expect(
			second?._tag === "GotGameChange" ? second.feed?.[0]?.text : undefined,
		).toBe("1 leaked · 2 leaked");
	});

	test("an empty transaction ships nothing", () => {
		const r = rig();
		r.db.store.transaction(() => {});
		expect(r.offers).toHaveLength(0);
	});

	test("W14: the income window computes the rolling per-minute inflow", async () => {
		const r = rig();
		r.h.markApplied();
		// First sample at t=0: the window holds one sample — null, the
		// honest "—".
		r.set(0);
		r.h.world(worldRow(1, { resource: 0 }));
		await flush();
		expect(summaryOf(r.offers, 0)?.incomePerMin).toBeNull();
		// 30 earned over 30 s: a 60/min projection.
		r.set(30_000);
		r.h.world(worldRow(2, { resource: 30 }));
		await flush();
		expect(summaryOf(r.offers, 1)?.incomePerMin).toBe(60);
		// Spending within the step adds no sample; the next sample reads
		// gains only — the counter measures what the defense earns. The
		// first sample (t=0) is now past the 30 s window, so the rate reads
		// the surviving pair: 30 gains over the last 1 s.
		r.set(30_500);
		r.h.world(worldRow(3, { resource: 20 }));
		await flush();
		r.set(31_000);
		r.h.world(worldRow(4, { resource: 20 }));
		await flush();
		expect(summaryOf(r.offers, 3)?.incomePerMin).toBe(1800);
		// Past the 30 s window the oldest samples drop out of the rate: the
		// surviving window is t=31 s..61 s, 10 gains over 30 s.
		r.set(61_000);
		r.h.world(worldRow(5, { resource: 30 }));
		await flush();
		expect(summaryOf(r.offers, 4)?.incomePerMin).toBe(20);
	});

	test("W14: a sample inside the step changes nothing", async () => {
		const r = rig();
		r.h.markApplied();
		r.set(0);
		r.h.world(worldRow(1, { resource: 30 }));
		await flush();
		// 500 ms in: under the sample step — no second sample lands, so the
		// window still holds one and the income stays null.
		r.set(500);
		r.h.world(worldRow(2, { resource: 40 }));
		await flush();
		expect(summaryOf(r.offers, 1)?.incomePerMin).toBeNull();
	});

	test("a counted burst ships nothing — the plate keeps its health (R9)", async () => {
		const db = createGameStore();
		const { clock, set } = scriptedClock();
		const offers: Array<ShellMessage> = [];
		const changes = createChangeListener(
			db,
			clock,
			() => 0,
			(message) => {
				offers.push(message);
			},
		);
		db.store.addDidFinishTransactionListener(changes.listener);
		const h = createHandlers(db, clock, {
			towers: () => {
				throw new Error("armed fault");
			},
		});
		h.markApplied();
		set(100);
		h.towerUpserted(towerRow(1, 10, 10));
		await flush();
		expect(h.failedBursts()).toBe(1);
		expect(offers).toHaveLength(0);
	});

	test("a listener throw is caught, counted, and never escapes the burst close", async () => {
		let canaryFired = false;
		const db = createGameStore();
		const { clock, set } = scriptedClock();
		const changes = createChangeListener(
			db,
			clock,
			() => 0,
			() => {
				throw new Error("the offer exploded");
			},
		);
		db.store.addDidFinishTransactionListener(changes.listener);
		db.store.addDidFinishTransactionListener(() => {
			canaryFired = true;
		});
		const h = createHandlers(db, clock);
		h.markApplied();
		set(100);
		h.world(worldRow(1));
		await flush();
		expect(changes.failedChanges()).toBe(1);
		expect(canaryFired).toBe(true);
		// The store outlives the failed change: the next burst still closes.
		set(150);
		h.world(worldRow(2));
		await flush();
		expect(h.failedBursts()).toBe(0);
	});

	test("the readCursor seam drives which events ship", async () => {
		const db = createGameStore();
		const { clock, set } = scriptedClock();
		let cursor = 0;
		const offers: Array<ShellMessage> = [];
		const changes = createChangeListener(
			db,
			clock,
			() => cursor,
			(message) => {
				offers.push(message);
			},
		);
		db.store.addDidFinishTransactionListener(changes.listener);
		const h = createHandlers(db, clock);
		h.markApplied();
		set(100);
		h.world(worldRow(1));
		await flush();
		set(150);
		h.enemyUpserted(enemy(1, 10, 10));
		h.enemyDeleted(enemy(1, 10, 10));
		await flush();
		const events = offers[1]?._tag === "GotGameChange" ? offers[1].events : [];
		expect(events).toHaveLength(2);
		cursor = events[events.length - 1]?.seq ?? 0;
		set(200);
		h.enemyUpserted(enemy(2, 20, 20));
		h.enemyDeleted(enemy(2, 20, 20));
		await flush();
		const next = offers[2]?._tag === "GotGameChange" ? offers[2].events : [];
		expect(next).toHaveLength(2);
		expect(next[0]?.id).toBe("2");
	});
});
