// The game database as an application resource (008 R8): the store, the
// handlers, and the clock are created exactly once at entry start —
// outside every mount and resource scope — and handed to the shell as one
// service. The connection resource binds SDK events onto the handlers and
// constructs nothing; the change feed reads through the same shape.

import { Context, Layer } from "effect";

import type { Clock } from "../game/db/clock";
import type { GameStore } from "../game/db/store";
import type { Handlers } from "../game/handlers";

export interface GameDbService {
	readonly db: GameStore;
	readonly handlers: Handlers;
	readonly clock: Clock;
}

export class GameDb extends Context.Service<GameDb, GameDbService>()(
	"htd/GameDb",
) {}

export const gameDb = (service: GameDbService): Layer.Layer<GameDb> =>
	Layer.succeed(GameDb, service);

// ---- the borrow seam (008 R8/P8) ----
//
// foldkit provides resources to Commands and Subscriptions, not to mount
// streams, so the arena mount and the perf seed cannot read the GameDb
// service through the runtime context. The entry registers the one
// created-once service instance here before the runtime starts; both
// consumers borrow the SAME instance through `borrowGameDb`. Nothing but
// `entry.ts` may register; nothing here constructs.

let registered: GameDbService | null = null;

/** Register the created-once service (R8: exactly one call, at entry
 *  start). A second registration is a bug and throws. */
export const registerGameDb = (service: GameDbService): void => {
	if (registered !== null) {
		throw new Error("the game database service is already registered");
	}
	registered = service;
};

/** The created-once service, borrowed (R8). Throws when the entry has not
 *  run — a caller outside the application's lifetime. */
export const borrowGameDb = (): GameDbService => {
	if (registered === null) {
		throw new Error("the game database service is not registered yet");
	}
	return registered;
};
