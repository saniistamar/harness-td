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

import { Effect, Option, Queue, Schema, Stream } from "effect";
import { Subscription } from "foldkit";
import type { Clock } from "../game/db/clock";
import { type GameStore, readEnemyRead, readFeedRows } from "../game/db/store";
import { since } from "../game/events";
import { hudSummary } from "../game/projections/hud";
import type { Model } from "../main";
import { Message, Selection, type Message as ShellMessage } from "../message";
import { GameDb } from "./db";

export interface ChangeListener {
	/** The total listener: register it with addDidFinishTransactionListener,
	 *  deregister by the returned id. */
	readonly listener: () => void;
	/** Change failures caught and counted (R9) — the close never sees them. */
	readonly failedChanges: () => number;
}

/** The R9 listener, factored out of the stream so tests drive a plain
 *  store: register it, run bursts through the handlers, read the offers.
 *  The feed cursor and the selection ride the model like the event cursor
 *  (P6.3) — the default 0 ships the whole table once at boot. */
export function createChangeListener(
	db: GameStore,
	clock: Clock,
	readCursor: () => number,
	offer: (message: ShellMessage) => void,
	readFeedCursor: () => number = () => 0,
	readSelection: () => Model["selection"] | null = () => null,
): ChangeListener {
	let failedChanges = 0;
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
				// The feed's cursor-incremental ride (P6.3): rows past the
				// model's cursor, ascending — absent when the cursor already
				// covers the table (the 20 Hz world ticks must not re-ship 256
				// rows a second). A same-tick fold updates the row in place;
				// its id stays below the cursor. Re-ship the current tick's
				// rows so the model can merge the folded text by id (the model
				// dedupes by id).
				const feedRows = readFeedRows(db);
				const latestTick = feedRows.reduce(
					(max, row) => Math.max(max, Number(row.tick)),
					-1,
				);
				const freshFeed = feedRows
					.filter(
						(row) =>
							row.id > readFeedCursor() || Number(row.tick) === latestTick,
					)
					.map((row) => ({
						id: Number(row.id),
						tick: Number(row.tick),
						kind: row.kind,
						actor: row.actor,
						text: row.text,
						details: row.details,
						note: row.note,
						...(row.anchorX === undefined ? {} : { anchorX: row.anchorX }),
						...(row.anchorY === undefined ? {} : { anchorY: row.anchorY }),
					}));
				// The selected enemy's read refreshes with the transaction so a
				// mid-fight selection tracks its row (027 R7).
				const selection = readSelection();
				const selected =
					selection !== null &&
					Option.isSome(selection) &&
					selection.value.tag === "enemy"
						? readEnemyRead(db, selection.value.id)
						: undefined;
				offer(
					Message.GotGameChange({
						summary,
						events,
						...(freshFeed.length > 0 ? { feed: freshFeed } : {}),
						...(selected !== undefined ? { selected } : {}),
					}),
				);
			} catch {
				failedChanges += 1;
			}
		},
		failedChanges: () => failedChanges,
	};
}

/** The changes as a foldkit subscription. The cursor rides the dependencies
 *  under a keep-alive equivalence — the stream registers the listener once
 *  at boot and reads the latest cursor per transaction through
 *  `readDependencies`, so cursor updates never restart the hook. */
export const changeSubscriptions = Subscription.make<Model, Message, GameDb>()(
	(entry) => ({
		gameChanges: entry(
			{
				cursor: Schema.Number,
				feedCursor: Schema.Number,
				selection: Schema.Option(Selection),
			},
			{
				modelToDependencies: (model) => ({
					cursor: model.cursor,
					feedCursor: model.feedCursor,
					selection: model.selection,
				}),
				// The cursors ride readDependencies: the listener registers
				// once at boot and reads the latest cursors per transaction,
				// so an append never restarts the hook.
				keepAliveEquivalence: () => true,
				dependenciesToStream: (_dependencies, readDependencies) =>
					Stream.unwrap(
						Effect.gen(function* () {
							const gameDb = yield* GameDb;
							return Stream.callback<ShellMessage>((queue) =>
								Effect.acquireRelease(
									Effect.sync(() => {
										const changes = createChangeListener(
											gameDb.db,
											gameDb.clock,
											() => readDependencies().cursor,
											(message) => {
												Queue.offerUnsafe(queue, message);
											},
											() => readDependencies().feedCursor,
											() => readDependencies().selection,
										);
										const id = gameDb.db.store.addDidFinishTransactionListener(
											changes.listener,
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
