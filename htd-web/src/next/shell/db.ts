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
