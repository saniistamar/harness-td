// The shell's commands (008 P6.4): the four server calls, each declaring
// its success, refusal, and failure messages. Refusal strings parse
// through shell/refusals (W4 — the strict-flag carry of net/refusals): a
// shaped `CODE: …` is a validation refusal and carries its E_* code,
// everything else is a transport failure riding raw. Every error is
// caught — a command's refusal or failure message is the honest answer,
// never a crash.
//
// PushProgram receives the program once, from the editor's message: the
// model holds no draft (008 P6.3), so the debounce carries the program to
// its settle completion and the settle completion carries it here.

import { Array as Arr, Effect, Schema } from "effect";
import { Command } from "foldkit";

import type { DbConnection } from "../../module_bindings";
import { Message, type RefusalRow } from "../message";
import { type GameConnectionService, GameConnectionTag } from "./connection";
import { parseRefusals } from "./refusals";

/** W4: the server's answer splits at the refusal shape — validation
 *  refusals keep their codes, a transport failure rides as one raw line
 *  and never renders as a calm state. A naked failure names the command
 *  that failed, not a shared "push failed". */
function outcome<R extends Message, F extends Message>(
	error: unknown,
	fallback: string,
	refused: (refusals: ReadonlyArray<RefusalRow>) => R,
	failed: (reason: string) => F,
): R | F {
	const raw =
		error instanceof Error ? error.message : String(error ?? fallback);
	const refusals = parseRefusals(raw);
	if (Arr.some(refusals, (refusal) => refusal.validation)) {
		return refused(
			Arr.map(refusals, (refusal) => ({
				code: refusal.code,
				text: refusal.text,
				...(refusal.node !== undefined ? { node: refusal.node } : {}),
				validation: refusal.validation,
			})),
		);
	}
	const text = Arr.isArrayEmpty(refusals)
		? raw
		: Arr.map(refusals, (refusal) => refusal.text).join("; ");
	return failed(text.length > 0 ? text : fallback);
}

const serverCall = <S extends Message, R extends Message, F extends Message>(
	invoke: (conn: DbConnection) => Promise<unknown>,
	fallback: string,
	succeed: () => S,
	refused: (refusals: ReadonlyArray<RefusalRow>) => R,
	failed: (reason: string) => F,
): Effect.Effect<S | R | F, never, GameConnectionService> =>
	GameConnectionTag.get.pipe(
		Effect.flatMap(({ conn }) =>
			Effect.tryPromise({
				try: () => invoke(conn),
				catch: (error) => error,
			}),
		),
		Effect.as(succeed()),
		Effect.catch((error) =>
			Effect.succeed(outcome(error, fallback, refused, failed)),
		),
	);

export const PushProgram = Command.define("PushProgram", {
	args: { moduleId: Schema.Number, programJson: Schema.String },
	messages: [
		Message.SucceededPushProgram,
		Message.RefusedPushProgram,
		Message.FailedPushProgram,
	],
	execute: ({ moduleId, programJson }) =>
		serverCall(
			(conn) => conn.reducers.pushProgram({ moduleId, programJson }),
			"push program failed",
			() => Message.SucceededPushProgram(),
			(refusals) => Message.RefusedPushProgram({ refusals }),
			(reason) => Message.FailedPushProgram({ reason }),
		),
});

export const PlaceModule = Command.define("PlaceModule", {
	args: { x: Schema.Number, y: Schema.Number },
	messages: [
		Message.SucceededPlaceModule,
		Message.RefusedPlaceModule,
		Message.FailedPlaceModule,
	],
	execute: ({ x, y }) =>
		serverCall(
			(conn) => conn.reducers.placeModule({ x, y }),
			"place module failed",
			() => Message.SucceededPlaceModule(),
			(refusals) => Message.RefusedPlaceModule({ refusals }),
			(reason) => Message.FailedPlaceModule({ reason }),
		),
});

export const RemoveModule = Command.define("RemoveModule", {
	args: { moduleId: Schema.Number },
	messages: [
		Message.SucceededRemoveModule,
		Message.RefusedRemoveModule,
		Message.FailedRemoveModule,
	],
	execute: ({ moduleId }) =>
		serverCall(
			(conn) => conn.reducers.removeModule({ moduleId }),
			"remove module failed",
			() => Message.SucceededRemoveModule(),
			(refusals) => Message.RefusedRemoveModule({ refusals }),
			(reason) => Message.FailedRemoveModule({ reason }),
		),
});

export const ResetWorld = Command.define("ResetWorld", {
	messages: [
		Message.SucceededResetWorld,
		Message.RefusedResetWorld,
		Message.FailedResetWorld,
	],
	execute: serverCall(
		(conn) => conn.reducers.resetWorld({}),
		"reset world failed",
		() => Message.SucceededResetWorld(),
		(refusals) => Message.RefusedResetWorld({ refusals }),
		(reason) => Message.FailedResetWorld({ reason }),
	),
});
