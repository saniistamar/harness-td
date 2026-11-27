// The ruled `~` grammar's tests (008 P9.1, carried into P9.2/P9.3): the
// pure helper beside the moved editor tests. The pins: a literal wait
// reads its clamped `Nt` (the interpreter clamps
// `t.round().clamp(1, MOVE_MAX_TICKS)` — interpret.rs:243); a wired `t`
// keeps `~`; move always keeps `~` (its charge badge carries the number);
// static costs pass through; unknown-cost nodes stay dynamic.

import { describe, expect, it } from "vitest";
import { costBadge, WAIT_MAX_TICKS, waitLiteralTicks } from "./cost";
import { MOVE, nodeType, WAIT } from "./registry";

const badge = (
	key: string,
	fields?: Record<string, unknown>,
	pinWired: (pin: string) => boolean = () => false,
): { text: string; dynamic: boolean } =>
	costBadge(nodeType(key), fields as never, pinWired);

describe("the ruled ~ grammar", () => {
	it("renders a literal wait's clamped ticks", () => {
		expect(badge("flow.wait", { t: 10 })).toEqual({
			text: "10t",
			dynamic: false,
		});
		expect(badge("flow.wait", { t: 1 })).toEqual({
			text: "1t",
			dynamic: false,
		});
		// No field: the literal default (1 tick) resolves — never a bare ~.
		expect(badge("flow.wait")).toEqual({ text: "1t", dynamic: false });
		// A non-number field reads as the default (the header's guard).
		expect(badge("flow.wait", { t: "wired" })).toEqual({
			text: "1t",
			dynamic: false,
		});
	});

	it("keeps ~ on a wait whose t pin is wired", () => {
		expect(badge("flow.wait", { t: 10 }, (pin) => pin === "t")).toEqual({
			text: "~",
			dynamic: true,
		});
	});

	it("keeps ~ on move in every shape", () => {
		expect(badge("flow.move")).toEqual({ text: "~", dynamic: true });
		expect(badge("flow.move", { tx: 100, ty: 0 })).toEqual({
			text: "~",
			dynamic: true,
		});
		expect(badge(MOVE, {}, () => true)).toEqual({ text: "~", dynamic: true });
		expect(WAIT).toBe("flow.wait");
		expect(MOVE).toBe("flow.move");
	});

	it("passes static costs through", () => {
		expect(badge("flow.start")).toEqual({ text: "0t", dynamic: false });
		expect(badge("flow.rotate")).toEqual({ text: "6t", dynamic: false });
		expect(badge("flow.fire")).toEqual({ text: "4t", dynamic: false });
		expect(badge("decide.noul")).toEqual({ text: "40t", dynamic: false });
		// Value nodes are tick-free (019 P4.1, 016 D1): they price no badge
		// at all — the 1-tick read fallback is gone.
		expect(badge("value.add")).toEqual({ text: "", dynamic: false });
		expect(badge("value.constant")).toEqual({ text: "", dynamic: false });
		expect(badge("value.if")).toEqual({ text: "", dynamic: false });
		expect(badge("weapon.beam")).toEqual({ text: "", dynamic: false });
	});

	it("clamps like the interpreter", () => {
		expect(waitLiteralTicks(0)).toBe(1);
		expect(waitLiteralTicks(0.4)).toBe(1);
		expect(waitLiteralTicks(2.6)).toBe(3);
		expect(waitLiteralTicks(-5)).toBe(1);
		expect(waitLiteralTicks(99_999)).toBe(WAIT_MAX_TICKS);
		expect(WAIT_MAX_TICKS).toBe(1200);
	});
});
