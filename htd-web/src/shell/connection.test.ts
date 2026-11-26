// The connection endings' routing table (008 P10.5 MUST 1, R6): the one
// load-bearing branch whose failure strands a spectator on a plate that
// lies. The story suite feeds the mapped messages straight into the update,
// so it stays green if connection.ts stopped emitting them — this suite
// pins the mapping itself. The SDK 2.16.3 shapes are the source of truth:
// `nextReconnectAttempt?` (and its delay) trail both failure callbacks, and
// both are `undefined` exactly when the SDK will never retry
// (db_connection_builder.d.ts onConnectError/onDisconnect; the SDK's own
// terminal check in connection_manager.ts compares against `undefined`).

import { describe, expect, test } from "vitest";
import { Message } from "../message";
import { routeConnectError, routeDisconnect } from "./connection";

describe("the connection ending routing (R6)", () => {
	test("connect-error WITH retry args routes the retrying (Disconnected) path", () => {
		expect(routeConnectError(1, new Error("handshake timeout"))).toEqual(
			Message.Disconnected({
				reason: "connect failed: Error: handshake timeout",
			}),
		);
	});

	test("connect-error WITHOUT retry args routes the terminal (CannotReach) path", () => {
		// A failed FIRST connect: the SDK never retries — the acquire ends,
		// and the resource's onAcquireError carries this CannotReach.
		expect(routeConnectError(undefined, new Error("refused"))).toEqual(
			Message.CannotReach({ reason: "connect failed: Error: refused" }),
		);
	});

	test("disconnect WITH retry args routes the retrying (Disconnected) path", () => {
		expect(routeDisconnect(3, new Error("socket closed"))).toEqual(
			Message.Disconnected({ reason: "socket closed" }),
		);
	});

	test("disconnect WITHOUT retry args routes CannotReach", () => {
		// The terminal endings (protocol close codes 1002/1003/1007/1008,
		// identity change) carry no retry args; a dropped error still names
		// the honest default.
		expect(routeDisconnect(undefined, undefined)).toEqual(
			Message.CannotReach({ reason: "connection closed" }),
		);
		expect(routeDisconnect(undefined, new Error("identity changed"))).toEqual(
			Message.CannotReach({ reason: "identity changed" }),
		);
	});

	test("the zero trap: nextAttempt 0 is a real retrying value (the SDK numbers attempts)", () => {
		// `0` is falsy but defined — a truthiness check would strand a live
		// automatic reconnect on the cannot-reach plate (Joe's row).
		expect(routeConnectError(0, new Error("first retry failed"))).toEqual(
			Message.Disconnected({
				reason: "connect failed: Error: first retry failed",
			}),
		);
		expect(routeDisconnect(0, new Error("first retry dropped"))).toEqual(
			Message.Disconnected({ reason: "first retry dropped" }),
		);
	});
});
