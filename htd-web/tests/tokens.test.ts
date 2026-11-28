// 024 D7: the watch's palette is the pie deck's, value by value. The keys
// are the renderer's contract; the values are the design system's.

import { describe, expect, test } from "vitest";
import { C, palette } from "../../slides/slides/harness-td-pie/tokens";
import { PALETTE } from "../src/tokens";

describe("the watch's palette", () => {
	test("every key takes the deck's value", () => {
		const expected: Record<string, string> = {
			bg: palette.bg,
			field: C.ground,
			ring: C.ring,
			ringFaint: C.ringFaint,
			fg: C.ivory,
			muted: C.muted,
			accent: palette.accent,
			accentDim: C.amberDim,
			danger: C.danger,
			ok: C.sage,
			warn: C.amberDeep,
			tower: C.ivory,
			shield: C.muted,
			panel: C.panel,
			surface: C.surface,
			nodeBg: C.node,
			flowHeader: C.flowHeader,
			valueHeader: C.valueHeader,
			wireExec: C.ivory,
		};
		expect(Object.keys(PALETTE).sort()).toEqual(Object.keys(expected).sort());
		for (const [key, value] of Object.entries(expected)) {
			expect(PALETTE[key as keyof typeof PALETTE], key).toBe(value);
		}
	});

	test("no key keeps the cool cabinet value", () => {
		expect(PALETTE.bg).not.toBe("#101318");
		expect(PALETTE.field).not.toBe("#0b0d10");
		expect(PALETTE.accent).not.toBe("#ffbe5c");
	});
});
