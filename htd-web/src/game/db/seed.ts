// The test seed (008 P5.1): `toJson` and `setJson` wrap the store's JSON
// snapshot pair, so a test seeds a full store from a string with no
// connection involved. (TinyBase v10 names the read side `getJson`; the
// D5 contract's name for the pair is kept here.)

import type { GameStore } from "./store";
import { createGameStore } from "./store";

/** The store's tables and values as one JSON string. */
export function toJson(db: GameStore): string {
	return db.store.getJson();
}

/** Replace the store's content wholesale from a JSON string. */
export function setJson(db: GameStore, json: string): GameStore {
	db.store.setJson(json);
	return db;
}

/** A fresh store seeded from JSON — the no-connection seed path. */
export function seed(json: string): GameStore {
	return setJson(createGameStore(), json);
}
