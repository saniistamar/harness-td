// The arena's downward channel (008 P8.2, R7) — the lib half: the receiver
// registry keyed by the element the mount owns, the bind pair, and the
// send pair. Props are captured at mount and never refreshed, so shell →
// arena state rides a Command dispatched to the arena's element into the
// queue the mount's stream consumes. An unmounted or dead arena swallows
// the command — the model's `placing` flag stays the shell's truth.
//
// The product's arm/clear Commands (which carry the shell's completion
// messages and the view-owned element ids) live in `mounts.ts`; a dev
// showcase binds and sends the same shape without them.

/** What the shell can tell the arena: placement armed, placement cleared
 *  (the armed/cleared pair of R7). */
export type ArenaCommand =
	| { readonly tag: "armed" }
	| { readonly tag: "cleared" };

/** The queue the mount's stream consumes, keyed by the element it owns. */
const receivers = new WeakMap<Element, (command: ArenaCommand) => void>();

/** Bind the element's receiver; the returned unbind runs at release, so
 *  a dead mount never receives a younger command. */
export const bindArenaChannel = (
	element: Element,
	receive: (command: ArenaCommand) => void,
): (() => void) => {
	receivers.set(element, receive);
	return () => {
		if (receivers.get(element) === receive) receivers.delete(element);
	};
};

/** Send one command to a bound element's queue. No binding, no delivery
 *  — the dispatch is a no-op (the plate names the dead process; the arm
 *  is never silently armed against nothing). */
export const sendArenaCommand = (
	element: Element,
	command: ArenaCommand,
): void => {
	receivers.get(element)?.(command);
};
