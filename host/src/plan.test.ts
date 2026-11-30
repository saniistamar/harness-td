import assert from "node:assert/strict";
import { test } from "node:test";
import {
	availableSlots,
	fitProblem,
	freePlanLine,
	maxPlayersFor,
	seatNames,
} from "./plan.ts";

test("the free plan holds two players: one world and two seats", () => {
	assert.equal(maxPlayersFor(3), 2);
	assert.equal(
		fitProblem({ players: 2, needed: 3, limit: 3, others: [] }),
		null,
	);
	const refused = fitProblem({ players: 3, needed: 4, limit: 3, others: [] });
	assert.match(refused ?? "", /needs 4 sprites/);
	assert.match(refused ?? "", /allows 3 active\/warm/);
	assert.match(refused ?? "", /1 world \+ 2 players/);
});

test("other sprites consume the org slots", () => {
	assert.equal(availableSlots(3, 7, 6), 2);
	const refused = fitProblem({
		players: 2,
		needed: 3,
		limit: 3,
		available: 2,
		others: ["notes", "demo"],
	});
	assert.match(refused ?? "", /2 other sprites \(notes, demo\)/);
	assert.match(refused ?? "", /free the other sprites/);
});

test("an unknown limit does not block the plan", () => {
	assert.equal(
		fitProblem({ players: 6, needed: 7, limit: undefined, others: [] }),
		null,
	);
	assert.match(
		fitProblem({ players: 7, needed: 8, limit: undefined, others: [] }) ?? "",
		/from 1 to 6/,
	);
});

test("names are unique and exactly one per player", () => {
	assert.deepEqual(seatNames(2), ["Player 1", "Player 2"]);
	assert.deepEqual(seatNames(2, "Ada, Bo"), ["Ada", "Bo"]);
	assert.throws(() => seatNames(2, "Ada"), /1 names for 2 players/);
	assert.throws(() => seatNames(2, "Ada,Ada"), /must be unique/);
});

test("the free-plan note names the three sprites", () => {
	assert.match(freePlanLine(), /3 sprites/);
	assert.match(freePlanLine(), /1 world \+ 2 players/);
});
