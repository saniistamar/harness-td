// The change feed's R9 contracts (008 P6.2): one message per qualifying
// transaction — summary plus the events since the cursor, the feed rows
// past the cursor, the selected enemy's read — with empty and rolled-back
// transactions filtered, and a listener throw caught and counted instead
// of escaping into the burst close. The counted burst is the stale plate's
// proof: the burst is dropped, no summary ships, and the plate keeps its
// current health.

import { Option } from "effect";
import { describe, expect, test } from "vitest";

import { createGameStore } from "../game/db/store";
import { createHandlers } from "../game/handlers";
import {
	enemy,
	feedRow,
	flush,
	scriptedClock,
	towerRow,
	worldRow,
} from "../game/testing/rows";
import type { Message as ShellMessage } from "../message";
import { createChangeListener } from "./changes";

type Selection = import("effect").Option.Option<
	Extract<
		| { tag: "tower"; id: number }
		| { tag: "player"; id: number }
		| { tag: "enemy"; id: string },
		{ tag: "enemy" }
	>
>;

function rig(
	offer?: (message: ShellMessage) => void,
	readFeedCursor: () => number = () => 0,
	readSelection: () => Selection | null = () => null,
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
		readSelection,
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

describe("the change feed", () => {
	test("a live burst ships one message with the summary and events since the cursor", async () => {
		const r = rig();
		r.h.markApplied();
		r.set(100);
		r.h.world(worldRow(1, { kills: 7n, leaks: 2 }));
		await flush();
		expect(r.offers).toHaveLength(1);
		const first = r.offers[0];
		expect(first?._tag).toBe("GotGameChange");
		expect(first?._tag === "GotGameChange" && first.summary.wave).toBe(1);
		expect(
			first?._tag === "GotGameChange" && first.summary.counters.kills,
		).toBe(7);
		expect(
			first?._tag === "GotGameChange" && first.summary.counters.deaths,
		).toBe(2);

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

	test("a same-tick feed fold re-ships the row past the cursor, actor and details riding", async () => {
		const r = rig(undefined, () => 1);
		r.h.markApplied();
		r.h.feedInserted(
			feedRow(1, 5, "leak", "1 leaked", {
				details: "count: 1 · damage: 5",
			}),
		);
		await flush();
		const first = r.offers.at(-1);
		expect(
			first?._tag === "GotGameChange" ? first.feed?.[0]?.details : undefined,
		).toBe("count: 1 · damage: 5");
		expect(
			first?._tag === "GotGameChange" ? first.feed?.[0]?.actor : undefined,
		).toBe(0);
		r.h.feedInserted(
			feedRow(1, 5, "leak", "1 leaked · 2 leaked", {
				details: "count: 2 · damage: 9",
			}),
		);
		await flush();
		const second = r.offers.at(-1);
		expect(
			second?._tag === "GotGameChange" ? second.feed?.[0]?.text : undefined,
		).toBe("1 leaked · 2 leaked");
	});

	test("the selected enemy's read rides its transactions", async () => {
		const db = createGameStore();
		const { clock, set } = scriptedClock();
		let selection: Selection | null = null;
		const selectEnemy = Option.some({ tag: "enemy" as const, id: "3" });
		const offers: Array<ShellMessage> = [];
		const changes = createChangeListener(
			db,
			clock,
			() => 0,
			(message) => {
				offers.push(message);
			},
			() => 0,
			() => selection,
		);
		db.store.addDidFinishTransactionListener(changes.listener);
		const h = createHandlers(db, clock);
		h.markApplied();
		set(100);
		h.world(worldRow(1));
		h.enemyUpserted(enemy(3, 10, 10, { kind: "shield", hp: 9 }));
		await flush();
		// No selection: no selected read.
		expect(
			offers.every(
				(offer) =>
					offer._tag !== "GotGameChange" || offer.selected === undefined,
			),
		).toBe(true);
		// The selection names the enemy: the read ships (kind, health pair,
		// plain body).
		selection = selectEnemy;
		set(150);
		h.world(worldRow(2));
		await flush();
		const last = offers.at(-1);
		expect(last?._tag === "GotGameChange" && last.selected).toEqual({
			kind: "shield",
			hp: 9,
			maxHp: 9,
			boss: null,
			spawnWave: 1,
		});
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
