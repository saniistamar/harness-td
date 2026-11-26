// The change feed into the shell (008 P6.2): a did-finish-transaction
// listener on the store emits one GotGameChange message per qualifying
// transaction — the summary and the events since the model's cursor. There
// is no poller; a throttle lands only if P10 measures a need, under a
// Ruling.
//
// R9 keeps the listener total: empty and rolled-back transactions are
// filtered (TinyBase v10 fires did-finish for rolled-back transactions
// with their touched flags false), a throw is caught and counted instead
// of escaping into the burst close, and every read is synchronous — no
// await may run between begin() and the burst close. The plate reads the
// summary's current health, never a monotonic counter.

import { Effect, Queue, Schema, Stream } from "effect";
import { Subscription } from "foldkit";
import type { Clock } from "../game/db/clock";
import type { GameStore } from "../game/db/store";
import { since } from "../game/events";
import { hudSummary } from "../game/projections/hud";
import type { Model } from "../main";
import { Message, type Message as ShellMessage } from "../message";
import { GameDb } from "./db";

export interface ChangeFeed {
	/** The total listener: register it with addDidFinishTransactionListener,
	 *  deregister by the returned id. */
	readonly listener: () => void;
	/** Feed failures caught and counted (R9) — the close never sees them. */
	readonly failedFeeds: () => number;
}

/** The R9 listener, factored out of the stream so tests drive a plain
 *  store: register it, run bursts through the handlers, read the offers. */
export function createChangeListener(
	db: GameStore,
	clock: Clock,
	readCursor: () => number,
	offer: (message: ShellMessage) => void,
): ChangeFeed {
	let failedFeeds = 0;
	return {
		listener: () => {
			try {
				const [cellsTouched, valuesTouched] = db.store.getTransactionLog();
				// An empty burst and a burst rolled back by a failing handler
				// both read false-false: nothing shipped, the plate keeps its
				// current health.
				if (!cellsTouched && !valuesTouched) return;
				const events = since(db, readCursor());
				const summary = hudSummary(db, clock.now());
				offer(Message.GotGameChange({ summary, events }));
			} catch {
				failedFeeds += 1;
			}
		},
		failedFeeds: () => failedFeeds,
	};
}

/** The feed as a foldkit subscription. The cursor rides the dependencies
 *  under a keep-alive equivalence — the stream registers the listener once
 *  at boot and reads the latest cursor per transaction through
 *  `readDependencies`, so cursor updates never restart the hook. */
export const feedSubscriptions = Subscription.make<Model, Message, GameDb>()(
	(entry) => ({
		gameChanges: entry(
			{ cursor: Schema.Number },
			{
				modelToDependencies: (model) => ({ cursor: model.cursor }),
				keepAliveEquivalence: () => true,
				dependenciesToStream: (_dependencies, readDependencies) =>
					Stream.unwrap(
						Effect.gen(function* () {
							const gameDb = yield* GameDb;
							return Stream.callback<ShellMessage>((queue) =>
								Effect.acquireRelease(
									Effect.sync(() => {
										const feed = createChangeListener(
											gameDb.db,
											gameDb.clock,
											() => readDependencies().cursor,
											(message) => {
												Queue.offerUnsafe(queue, message);
											},
										);
										const id = gameDb.db.store.addDidFinishTransactionListener(
											feed.listener,
										);
										return id;
									}),
									(id) =>
										Effect.sync(() => {
											gameDb.db.store.delListener(id);
										}),
								).pipe(Effect.flatMap(() => Effect.never)),
							);
						}),
					),
			},
		),
	}),
);
