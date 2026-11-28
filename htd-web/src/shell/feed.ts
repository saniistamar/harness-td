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
import { readJournalRows, readWaveSplitRows } from "../game/db/store";
import { since } from "../game/events";
import { hudSummary } from "../game/projections/hud";
import type { Model } from "../main";
import { Message, type Message as ShellMessage } from "../message";
import { INCOME } from "../tokens";
import { GameDb } from "./db";

export interface ChangeListener {
	/** The total listener: register it with addDidFinishTransactionListener,
	 *  deregister by the returned id. */
	readonly listener: () => void;
	/** Feed failures caught and counted (R9) — the close never sees them. */
	readonly failedFeeds: () => number;
}

/** W14: the rolling per-minute resource inflow over the window (gains only —
 *  spending and resets are not negative income). The feed owns the samples:
 *  it is created once and registered once, so the ring outlives no scope and
 *  advances only on transactions. Null until the window holds two samples —
 *  the honest "—" renders instead. */
const incomeWindow = () => {
	const samples: Array<{ t: number; resource: number; gain: number }> = [];
	let lastSampledAt: number | undefined;
	return (resource: number, now: number): number | null => {
		if (lastSampledAt === undefined || now - lastSampledAt >= INCOME.sampleMs) {
			const prev = samples[samples.length - 1];
			const gain =
				prev === undefined ? 0 : Math.max(0, resource - prev.resource);
			samples.push({ t: now, resource, gain });
			lastSampledAt = now;
		}
		while (samples.length > 1 && now - (samples[0]?.t ?? 0) > INCOME.windowMs) {
			samples.shift();
		}
		const first = samples[0];
		const last = samples[samples.length - 1];
		if (first === undefined || last === undefined) return null;
		const dtMin = (last.t - first.t) / 60_000;
		if (dtMin <= 0) return null;
		let gains = 0;
		for (const sample of samples) gains += sample.gain;
		return Math.round(gains / dtMin);
	};
};

/** The R9 listener, factored out of the stream so tests drive a plain
 *  store: register it, run bursts through the handlers, read the offers.
 *  The journal and split cursors ride the model like the event cursor
 *  (P6.3) — the default 0s ship the whole table once at boot. */
export function createChangeListener(
	db: GameStore,
	clock: Clock,
	readCursor: () => number,
	offer: (message: ShellMessage) => void,
	readJournalCursor: () => number = () => 0,
	readSplitCursor: () => number = () => 0,
): ChangeListener {
	let failedFeeds = 0;
	const income = incomeWindow();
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
				// The Board's W14 counter rides the summary the feed ships.
				const summaryWithIncome = {
					...summary,
					incomePerMin: income(summary.counters.resource, clock.now()),
				};
				// The journal's and splits' cursor-incremental ride (P6.3):
				// rows past the model's cursors, ascending — absent when the
				// cursors already cover the tables (the 20 Hz world ticks
				// must not re-ship 256 rows a second).
				// A same-tick fold updates the row in place; its id stays below
				// the cursor. Re-ship the current tick's rows so the model can
				// merge the folded text by id (the model dedupes by id).
				const journalRows = readJournalRows(db);
				const latestTick = journalRows.reduce(
					(max, row) => Math.max(max, Number(row.tick)),
					-1,
				);
				const freshJournal = journalRows
					.filter(
						(row) =>
							row.id > readJournalCursor() || Number(row.tick) === latestTick,
					)
					.map((row) => ({
						id: Number(row.id),
						tick: Number(row.tick),
						kind: row.kind,
						text: row.text,
					}));
				const freshSplits = readWaveSplitRows(db)
					.filter((split) => split.id > readSplitCursor())
					.map((split) => ({
						id: Number(split.id),
						run: Number(split.run),
						wave: split.wave,
						clearTick: Number(split.clearTick),
						restarts: Number(split.restarts),
					}));
				offer(
					Message.GotGameChange({
						summary: summaryWithIncome,
						events,
						...(freshJournal.length > 0 ? { journal: freshJournal } : {}),
						...(freshSplits.length > 0 ? { splits: freshSplits } : {}),
					}),
				);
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
			{
				cursor: Schema.Number,
				journalCursor: Schema.Number,
				splitCursor: Schema.Number,
			},
			{
				modelToDependencies: (model) => ({
					cursor: model.cursor,
					journalCursor: model.journalCursor,
					splitCursor: model.splitCursor,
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
										const feed = createChangeListener(
											gameDb.db,
											gameDb.clock,
											() => readDependencies().cursor,
											(message) => {
												Queue.offerUnsafe(queue, message);
											},
											() => readDependencies().journalCursor,
											() => readDependencies().splitCursor,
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
