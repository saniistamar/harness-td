import { describe, expect, it } from "vitest";
import snapshot from "../src/rust_snapshot.json";
import {
	formatRefusal,
	KNOWN_CODES,
	parseRefusals,
	type Refusal,
	refusalToIssue,
} from "../src/shell/refusals";

/** The sole element, asserted loudly — the callers pin the parsed shape
 *  in the assertions below (noUncheckedIndexedAccess: a bare index reads
 *  `Refusal | undefined`). */
const one = (rs: Array<Refusal>): Refusal => {
	if (rs.length !== 1 || rs[0] === undefined) {
		throw new Error("expected exactly one refusal");
	}
	return rs[0];
};

describe("parseRefusals", () => {
	it("parses a single code: text (node id) as a validation refusal", () => {
		const r = parseRefusals(
			"E_CYCLE: value graph has a cycle through n5 (node n5)",
		);
		expect(r).toEqual([
			{
				code: "E_CYCLE",
				text: "value graph has a cycle through n5",
				node: "n5",
				validation: true,
			},
		]);
	});

	it("parses a program-level refusal without a node", () => {
		const r = parseRefusals(
			"E_START_COUNT: program needs exactly one start node (found 0)",
		);
		expect(r).toEqual([
			{
				code: "E_START_COUNT",
				text: "program needs exactly one start node (found 0)",
				node: undefined,
				validation: true,
			},
		]);
	});

	it('splits a joined refusal string on "; "', () => {
		const r = parseRefusals(
			"E_DUP_ID: duplicate node id n2 (node n2); E_BAD_PIN: bad source pin n9.out (node n9)",
		);
		expect(r).toHaveLength(2);
		expect(r[0]).toMatchObject({ code: "E_DUP_ID", node: "n2" });
		expect(r[1]).toMatchObject({ code: "E_BAD_PIN", node: "n9" });
	});

	it("W4: transport failures stay transport — raw text, never re-badged", () => {
		const r = parseRefusals("connection lost mid-call");
		expect(r).toEqual([
			{
				code: "",
				text: "connection lost mid-call",
				node: undefined,
				validation: false,
			},
		]);
		// The display line carries no badge for transport text.
		expect(formatRefusal(one(r))).toBe("connection lost mid-call");
	});

	it("W4: mixed refusal + transport split correctly", () => {
		const r = parseRefusals(
			"E_CYCLE: value graph has a cycle through n5 (node n5); websocket closed",
		);
		expect(r).toHaveLength(2);
		expect(r[0]).toMatchObject({ code: "E_CYCLE", validation: true });
		expect(r[1]).toMatchObject({
			code: "",
			text: "websocket closed",
			validation: false,
		});
	});

	it("returns [] for empty input", () => {
		expect(parseRefusals("")).toEqual([]);
		expect(parseRefusals("  ")).toEqual([]);
	});

	it("recognizes every code the module vocabulary names (W6: pinned to the snapshot)", () => {
		for (const code of snapshot.refusalCodes) {
			expect(code in KNOWN_CODES, `${code} unpinned`).toBe(true);
		}
		for (const code of [
			"E_CYCLE",
			"E_TOO_LARGE",
			"E_TOWER",
			"E_POOR",
			"E_EVAL_BUDGET",
			"E_NO_MODULE",
		]) {
			expect(code in KNOWN_CODES).toBe(true);
		}
	});

	it("maps to issues and formats display lines", () => {
		const r = one(
			parseRefusals("E_DIV_ZERO: divides by a static zero (node v9)"),
		);
		expect(refusalToIssue(r)).toEqual({
			code: "E_DIV_ZERO",
			message: "divides by a static zero",
			nodeId: "v9",
		});
		expect(formatRefusal(r)).toBe("E_DIV_ZERO: divides by a static zero · v9");
		const p = one(parseRefusals("E_VERSION: program version must be 1"));
		expect(formatRefusal(p)).toBe("E_VERSION: program version must be 1");
	});
});
