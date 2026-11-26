// The change feed's R9 contracts (008 P6.2): one message per qualifying
// transaction — summary plus the events since the cursor — with empty and
// rolled-back transactions filtered, and a feed throw caught and counted
// instead of escaping into the burst close. The counted burst is the
// stale plate's proof: the burst is dropped, no summary ships, and the
// plate keeps its current health.

import { describe, expect, test } from "vitest";

import { createGameStore } from "../game/db/store";
import { createHandlers } from "../game/handlers";
import {
	enemy,
	flush,
	moduleRow,
	scriptedClock,
	worldRow,
} from "../game/testing/rows";
import type { Message as ShellMessage } from "../message";
import { createChangeListener } from "./feed";

function rig(offer?: (message: ShellMessage) => void) {
	const db = createGameStore();
	const { clock, set } = scriptedClock();
	let cursor = 0;
	const offers: Array<ShellMessage> = [];
	const feed = createChangeListener(
		db,
		clock,
		() => cursor,
		offer ??
			((message) => {
				offers.push(message);
			}),
	);
	db.store.addDidFinishTransactionListener(feed.listener);
	return {
		db,
		h: createHandlers(db, clock),
		set,
		offers,
		feed,
		setCursor: (next: number) => {
			cursor = next;
		},
	};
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

	test("an empty transaction ships nothing", () => {
		const r = rig();
		r.db.store.transaction(() => {});
		expect(r.offers).toHaveLength(0);
	});

	test("a counted burst ships nothing — the plate keeps its health (R9)", async () => {
		const db = createGameStore();
		const { clock, set } = scriptedClock();
		const offers: Array<ShellMessage> = [];
		const feed = createChangeListener(
			db,
			clock,
			() => 0,
			(message) => {
				offers.push(message);
			},
		);
		db.store.addDidFinishTransactionListener(feed.listener);
		const h = createHandlers(db, clock, {
			modules: () => {
				throw new Error("armed fault");
			},
		});
		h.markApplied();
		set(100);
		h.moduleUpserted(moduleRow(1, 10, 10));
		await flush();
		expect(h.failedBursts()).toBe(1);
		expect(offers).toHaveLength(0);
	});

	test("a feed throw is caught, counted, and never escapes the burst close", async () => {
		let canaryFired = false;
		const db = createGameStore();
		const { clock, set } = scriptedClock();
		const feed = createChangeListener(
			db,
			clock,
			() => 0,
			() => {
				throw new Error("the offer exploded");
			},
		);
		db.store.addDidFinishTransactionListener(feed.listener);
		db.store.addDidFinishTransactionListener(() => {
			canaryFired = true;
		});
		const h = createHandlers(db, clock);
		h.markApplied();
		set(100);
		h.world(worldRow(1));
		await flush();
		expect(feed.failedFeeds()).toBe(1);
		expect(canaryFired).toBe(true);
		// The store outlives the failed feed: the next burst still closes.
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
		const feed = createChangeListener(
			db,
			clock,
			() => cursor,
			(message) => {
				offers.push(message);
			},
		);
		db.store.addDidFinishTransactionListener(feed.listener);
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
