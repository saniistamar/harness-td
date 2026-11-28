// The SDK connection as a foldkit managed resource (008 P6.1, D17). The
// resource owns the connection's lifetime only: acquire resolves on the
// first connect, release disconnects at the stop, the SDK's automatic
// reconnect stays on — no hand-rolled backoff. The store and the handlers
// are created once at entry start (R8); acquire binds the SDK's events
// onto the handlers and constructs nothing. The game database outlives
// every reconnect because it lives outside this scope.
//
// R5: handlers.markApplied() runs synchronously inside the SDK's applied
// event — the SDK dispatches that event before the batch's row callbacks —
// and the Applied message rides separately, informing only the banner and
// the plate. A message-only path would invert W8.
//
// R6: the SDK never retries a failed FIRST connection, and its terminal
// endings (protocol close codes 1002/1003/1007/1008, identity change) get
// no retry either — absent retry args route cannot-reach; a failed
// reconnect attempt under a live automatic reconnect stays
// transport-stale.
//
// The SDK registers its lifecycle callbacks at build time, so acquire
// offers the post-connect events into a queue the resource owns; the
// subscription below drains that queue into the runtime. The queue lives
// and dies with the resource — nothing outlives its owner (008 D2).

import { Effect, Option, Queue, Schema, Stream } from "effect";
import { ManagedResource, Subscription } from "foldkit";
import type { Handlers } from "../game/handlers";
import type { Model } from "../main";
import { Message, type Message as ShellMessage } from "../message";
import { DbConnection, tables } from "../module_bindings";

/** Deploy-time knob: the setup script publishes the database and bakes
 *  the matching name into the build (VITE_DB_NAME). The default matches
 *  the setup script's published name. */
const DB_NAME = (import.meta.env.VITE_DB_NAME as string | undefined) ?? "htd";

/** One connection through the same-origin /stdb/ prefix (the frontman
 *  proxies exactly the audited SDK routes). NOTE the trailing slash:
 *  withUri joins relative segments, and WHATWG resolution drops the last
 *  segment without the slash — the request would land on /v1/... outside
 *  the mount (research F11). */
function connectionUri(): string {
	if (typeof location === "undefined") return "http://localhost:8080/stdb/";
	return new URL("/stdb/", location.origin).href;
}

interface GameConnection {
	readonly conn: DbConnection;
	readonly identity: string;
	/** Post-connect SDK events, drained by connectionSubscriptions. */
	readonly events: Queue.Queue<ShellMessage>;
}

export const GameConnectionTag =
	ManagedResource.tag<GameConnection>()("GameConnection");
export type GameConnectionService = ManagedResource.ServiceOf<
	typeof GameConnectionTag
>;

/** The row events bind straight onto the handlers: they carry no messages,
 *  the handlers are the only writers of the game database (008 D2), and
 *  each handler is already total — a throw rolls the burst back and counts
 *  it (008 P5.2). */
function bindRowCallbacks(conn: DbConnection, handlers: Handlers): void {
	const db = conn.db;
	db.worlds.onInsert((_ctx, row) => handlers.world(row));
	db.worlds.onUpdate((_ctx, _old, row) => handlers.world(row));
	db.waveStates.onInsert((_ctx, row) => handlers.waveState(row));
	db.waveStates.onUpdate((_ctx, _old, row) => handlers.waveState(row));
	db.runs.onInsert((_ctx, row) => handlers.runUpserted(row));
	db.runs.onUpdate((_ctx, _old, row) => handlers.runUpserted(row));
	db.players.onInsert((_ctx, row) => handlers.playerUpserted(row));
	db.players.onUpdate((_ctx, _old, row) => handlers.playerUpserted(row));
	db.players.onDelete((_ctx, row) => handlers.playerDeleted(row));
	db.waveSplits.onInsert((_ctx, row) => handlers.waveSplitInserted(row));
	db.feed.onInsert((_ctx, row) => handlers.feedInserted(row));
	db.feed.onUpdate((_ctx, _old, row) => handlers.feedInserted(row));
	db.towers.onInsert((_ctx, row) => handlers.towerUpserted(row));
	db.towers.onUpdate((_ctx, _old, row) => handlers.towerUpserted(row));
	db.towers.onDelete((_ctx, row) => handlers.towerDeleted(row));
	db.enemies.onInsert((_ctx, row) => handlers.enemyUpserted(row));
	db.enemies.onUpdate((_ctx, _old, row) => handlers.enemyUpserted(row));
	db.enemies.onDelete((_ctx, row) => handlers.enemyDeleted(row));
	db.projectiles.onInsert((_ctx, row) => handlers.projectileUpserted(row));
	db.projectiles.onUpdate((_ctx, _old, row) =>
		handlers.projectileUpserted(row),
	);
	db.projectiles.onDelete((_ctx, row) => handlers.projectileDeleted(row));
	db.beams.onInsert((_ctx, row) => handlers.beamInserted(row));
	db.beams.onDelete((_ctx, row) => handlers.beamDeleted(row));
}

// ---- the ending routing (R6, extracted pure for the table test — P10.5
// MUST 1) ----
//
// The SDK hands the next retry attempt as trailing callback args; they are
// absent exactly when the SDK will never retry — a failed FIRST connect or
// a terminal ending (protocol close codes 1002/1003/1007/1008, identity
// change) — and present when a retry is scheduled. Present includes `0`,
// the first scheduled attempt: the SDK numbers attempts, so the routing
// tests `undefined`, never truthiness. Absent args route cannot-reach
// (R6); a scheduled retry stays transport-stale. Pinned against SDK
// 2.16.3: `nextReconnectAttempt?` trails both callbacks
// (db_connection_builder.d.ts onConnectError/onDisconnect), and the SDK's
// own terminal check is `nextReconnectAttempt === undefined`
// (connection_manager.ts).
export const routeConnectError = (
	nextAttempt: number | undefined,
	error: Error,
): Message =>
	nextAttempt === undefined
		? Message.CannotReach({ reason: `connect failed: ${error}` })
		: Message.Disconnected({ reason: `connect failed: ${error}` });

export const routeDisconnect = (
	nextAttempt: number | undefined,
	error: Error | undefined,
): Message => {
	const reason = error?.message ?? "connection closed";
	return nextAttempt === undefined
		? Message.CannotReach({ reason })
		: Message.Disconnected({ reason });
};

export const createManagedResources = (handlers: Handlers) =>
	ManagedResource.make<Model, Message>()((entry) => ({
		gameConnection: entry(Schema.Option(Schema.Null), {
			resource: GameConnectionTag,
			// The connection lives for the whole application: acquired at the
			// start, released at the stop (D17). Transient drops never release
			// it — the SDK reconnects by itself.
			modelToMaybeRequirements: () => Option.some(null),
			acquire: () =>
				Effect.gen(function* () {
					const events = yield* Queue.unbounded<ShellMessage>();
					return yield* Effect.callback<GameConnection, Error>((resume) => {
						const offer = (message: ShellMessage): void => {
							Queue.offerUnsafe(events, message);
						};
						const conn = DbConnection.builder()
							.withUri(connectionUri())
							.withDatabaseName(DB_NAME)
							.withAutomaticReconnect()
							.onConnect((_connection, identity) => {
								resume(
									Effect.succeed({
										conn,
										events,
										identity: identity.toHexString(),
									}),
								);
							})
							.onAutomaticReconnect((_connection, identity) => {
								offer(
									Message.Reconnected({ identity: identity.toHexString() }),
								);
							})
							// The SDK hands the next retry attempt (and its delay) as
							// trailing callback args; the routing decision lives in
							// routeConnectError above. The terminal route ends the
							// acquire — the resource's onAcquireError carries the
							// same CannotReach (and its diagnosis line) to the
							// model; a scheduled retry rides the queue as stale.
							.onConnectError((_connection, error, nextAttempt) => {
								const message = routeConnectError(nextAttempt, error);
								if (message._tag === "CannotReach") {
									resume(Effect.fail(new Error(message.reason)));
									return;
								}
								offer(message);
							})
							.onDisconnect((_connection, error, nextAttempt) => {
								const message = routeDisconnect(nextAttempt, error);
								if (message._tag === "CannotReach") {
									// R6's copy is the plate's to carry, human only —
									// the raw reason stays here for diagnosis.
									console.error(
										"[htd] cannot reach the arena:",
										message.reason,
									);
								}
								offer(message);
							})
							.build();

						bindRowCallbacks(conn, handlers);
						conn
							.subscriptionBuilder()
							.onApplied(() => {
								// R5: synchronous, BEFORE the batch's row callbacks
								// dispatch (the SDK queues row callbacks and dispatches
								// them after this event). The Applied message rides
								// separately for the banner and the plate.
								handlers.markApplied();
								offer(Message.Applied());
							})
							.onError((context) => {
								offer(
									Message.FailedSubscription({
										reason:
											context.event instanceof Error
												? context.event.message
												: "subscription error",
									}),
								);
							})
							.subscribe([
								tables.worlds,
								tables.waveStates,
								tables.runs,
								tables.players,
								tables.waveSplits,
								tables.feed,
								tables.towers,
								tables.enemies,
								tables.projectiles,
								tables.beams,
							]);

						return Effect.void;
					});
				}),
			release: (connection) =>
				Effect.sync(() => {
					connection.conn.disconnect();
				}),
			// The resource resolves on the first connect: acquiring IS the
			// SDK's connect event, identity included.
			onAcquired: (connection) =>
				Message.Connected({ identity: connection.identity }),
			onAcquireError: (error) => {
				const reason = error instanceof Error ? error.message : String(error);
				console.error("[htd] cannot reach the arena:", reason);
				return Message.CannotReach({ reason });
			},
			onReleased: () => Message.ReleasedGameConnection(),
		}),
	}));

/** Drains the connection's event queue into the runtime. The stream starts
 *  on the first non-connecting status — acquire has resolved by then — and
 *  restarts on each status flap; the queue holds whatever arrives in the
 *  gap, and an interrupted take never loses a message. */
export const connectionSubscriptions = Subscription.make<
	Model,
	Message,
	GameConnectionService
>()((entry) => ({
	connectionEvents: entry(
		{ open: Schema.Boolean },
		{
			modelToDependencies: (model) => ({
				open: model.status._tag !== "Connecting",
			}),
			dependenciesToStream: ({ open }) =>
				Stream.when(
					Stream.unwrap(
						GameConnectionTag.get.pipe(
							Effect.map(({ events }) => Stream.fromQueue(events)),
							Effect.catchTag("ResourceNotAvailable", () =>
								Effect.succeed(Stream.empty),
							),
						),
					),
					Effect.sync(() => open),
				),
		},
	),
}));
