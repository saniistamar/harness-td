import { describe, expect, it } from "vitest";
import type { ProgramJson } from "../src/editor/types";
import { validate } from "../src/editor/validate";

const start: ProgramJson = {
	version: 1,
	nodes: [{ id: "n1", type: "flow.start", x: 0, y: 0 }],
	edges: [],
};

function prog(mod: (p: ProgramJson) => void): ProgramJson {
	const p = JSON.parse(JSON.stringify(start)) as ProgramJson;
	mod(p);
	return p;
}

function codes(p: unknown): string[] {
	return validate(p, JSON.stringify(p)).map((i) => i.code);
}

describe("light client validator", () => {
	it("accepts the minimal program", () => {
		expect(validate(start, JSON.stringify(start))).toEqual([]);
	});

	it("refuses stale versions", () => {
		expect(codes({ ...start, version: 2 })).toEqual(["E_VERSION"]);
	});

	it("refuses malformed shapes", () => {
		expect(codes(null)).toEqual(["E_MALFORMED"]);
		expect(codes({ version: 1 })).toEqual(["E_MALFORMED"]);
		expect(codes({ version: 1, nodes: [], edges: "x" })).toEqual([
			"E_MALFORMED",
		]);
	});

	it("refuses unknown node types with the node id", () => {
		const p = prog((q) =>
			q.nodes.push({ id: "n2", type: "value.pow", x: 0, y: 0 }),
		);
		const issues = validate(p, JSON.stringify(p));
		expect(issues.map((i) => i.code)).toEqual(["E_UNKNOWN_NODE"]);
		expect(issues[0].nodeId).toBe("n2");
	});

	it("refuses duplicate ids", () => {
		const p = prog((q) =>
			q.nodes.push({ id: "n1", type: "flow.start", x: 9, y: 9 }),
		);
		expect(codes(p)).toEqual(["E_DUP_ID"]);
	});

	it("refuses missing and extra start nodes", () => {
		expect(
			codes(
				prog((q) => {
					q.nodes = [];
				}),
			),
		).toEqual(["E_START_COUNT"]);
		const two = prog((q) =>
			q.nodes.push({ id: "n2", type: "flow.start", x: 5, y: 5 }),
		);
		expect(codes(two)).toEqual(["E_START_COUNT"]);
	});

	it("refuses oversized node counts and payloads", () => {
		const big = prog((q) => {
			q.nodes = Array.from({ length: 257 }, (_, i) => ({
				id: `n${i}`,
				type: "flow.start",
				x: 0,
				y: 0,
			}));
		});
		expect(codes(big)).toContain("E_TOO_LARGE");
		expect(codes(start)).not.toContain("E_TOO_LARGE"); // 257 nodes, not payload — both paths live in validate
	});

	it("refuses kind mismatches and bad pins", () => {
		const p = prog((q) => {
			q.nodes.push(
				{ id: "n2", type: "value.heading", x: 0, y: 0 },
				{ id: "n3", type: "flow.rotate", x: 0, y: 0, fields: {} },
			);
			q.edges.push({
				from: { node: "n1", pin: "next" },
				to: { node: "n2", pin: "out" },
			});
		});
		// n1.next (exec out) → n2.out (number out): bad target pin.
		expect(codes(p)).toContain("E_BAD_PIN");
		const mismatch = prog((q) => {
			q.nodes.push(
				{ id: "n2", type: "value.heading", x: 0, y: 0 },
				{ id: "n3", type: "flow.rotate", x: 0, y: 0, fields: {} },
			);
			q.edges.push({
				from: { node: "n1", pin: "next" },
				to: { node: "n3", pin: "deg" },
			});
		});
		expect(codes(mismatch)).toContain("E_KIND_MISMATCH");
	});

	it("refuses exec multi-out and value multi-in", () => {
		const multiOut = prog((q) => {
			q.nodes.push({ id: "n2", type: "flow.rotate", x: 0, y: 0, fields: {} });
			q.edges.push(
				{ from: { node: "n1", pin: "next" }, to: { node: "n2", pin: "in" } },
				{ from: { node: "n1", pin: "next" }, to: { node: "n2", pin: "in" } },
			);
		});
		expect(codes(multiOut)).toContain("E_MULTI_OUT");
		const multiIn = prog((q) => {
			q.nodes.push(
				{ id: "n2", type: "value.heading", x: 0, y: 0 },
				{ id: "n3", type: "flow.rotate", x: 0, y: 0, fields: {} },
			);
			q.edges.push(
				{ from: { node: "n2", pin: "out" }, to: { node: "n3", pin: "deg" } },
				{ from: { node: "n2", pin: "out" }, to: { node: "n3", pin: "deg" } },
			);
		});
		expect(codes(multiIn)).toContain("E_MULTI_IN");
	});

	it("refuses exec self-loops and static div-zero", () => {
		const selfLoop = prog((q) => {
			q.nodes.push({
				id: "n2",
				type: "flow.wait",
				x: 0,
				y: 0,
				fields: { t: 1 },
			});
			q.edges.push({
				from: { node: "n2", pin: "next" },
				to: { node: "n2", pin: "in" },
			});
		});
		expect(codes(selfLoop)).toContain("E_SELF_LOOP");
		const divZero = prog((q) => {
			q.nodes.push({ id: "n2", type: "value.div", x: 0, y: 0 });
		});
		expect(codes(divZero)).toContain("E_DIV_ZERO");
		const wired = prog((q) => {
			q.nodes.push(
				{ id: "n2", type: "value.div", x: 0, y: 0 },
				{ id: "n3", type: "value.constant", x: 0, y: 0, fields: { value: 2 } },
			);
			q.edges.push({
				from: { node: "n3", pin: "out" },
				to: { node: "n2", pin: "b" },
			});
		});
		expect(codes(wired)).not.toContain("E_DIV_ZERO");
	});

	it("W5: pre-checks the value cycle client-side (E_CYCLE before any push)", () => {
		const cycle = prog((q) => {
			q.nodes.push(
				{ id: "v1", type: "value.add", x: 0, y: 0 },
				{ id: "v2", type: "value.add", x: 0, y: 0 },
			);
			q.edges.push(
				{ from: { node: "v1", pin: "out" }, to: { node: "v2", pin: "a" } },
				{ from: { node: "v2", pin: "out" }, to: { node: "v1", pin: "a" } },
			);
		});
		const issues = validate(cycle, JSON.stringify(cycle));
		expect(issues.map((i) => i.code)).toContain("E_CYCLE");
		expect(issues.find((i) => i.code === "E_CYCLE")?.nodeId).toBe("v1");
		// A diamond (shared producer, no cycle) stays clean — exactly the
		// server's reachability semantics.
		const diamond = prog((q) => {
			q.nodes.push(
				{ id: "v0", type: "value.constant", x: 0, y: 0, fields: { value: 2 } },
				{ id: "v1", type: "value.add", x: 0, y: 0 },
				{ id: "v2", type: "value.add", x: 0, y: 0 },
			);
			q.edges.push(
				{ from: { node: "v0", pin: "out" }, to: { node: "v1", pin: "a" } },
				{ from: { node: "v0", pin: "out" }, to: { node: "v2", pin: "a" } },
				{ from: { node: "v1", pin: "out" }, to: { node: "v2", pin: "b" } },
			);
		});
		expect(codes(diamond)).not.toContain("E_CYCLE");
	});

	it("W5: wired-b accounting counts RAW edges, matching compile.rs", () => {
		// A wire into b from a node that does not exist: the server sees the raw
		// edge (no E_DIV_ZERO; the missing node is refused separately), so the
		// editor must too — the old client dropped invalid edges from its
		// accounting and flagged a phantom div-zero.
		const p = prog((q) => {
			q.nodes.push({ id: "n2", type: "value.div", x: 0, y: 0, fields: {} });
			q.edges.push({
				from: { node: "ghost", pin: "out" },
				to: { node: "n2", pin: "b" },
			});
		});
		expect(codes(p)).not.toContain("E_DIV_ZERO");
		expect(codes(p)).toContain("E_BAD_PIN");
	});

	// ---- 006 P4a: the decide grammar, mirrored with the module's codes ----

	it("mirrors E_DECIDE_INSTRUCTIONS (family-wide, non-string reads empty)", () => {
		const missing = prog((q) =>
			q.nodes.push({ id: "n2", type: "decide.noul", x: 0, y: 0 }),
		);
		const issues = validate(missing, JSON.stringify(missing));
		expect(issues.map((i) => i.code)).toContain("E_DECIDE_INSTRUCTIONS");
		expect(issues.find((i) => i.code === "E_DECIDE_INSTRUCTIONS")?.nodeId).toBe(
			"n2",
		);
		const empty = prog((q) =>
			q.nodes.push({
				id: "n2",
				type: "decide.score",
				x: 0,
				y: 0,
				fields: { instructions: "", min: 0, max: 10 },
			}),
		);
		expect(codes(empty)).toContain("E_DECIDE_INSTRUCTIONS");
		// A non-string instructions reads as empty on the module side.
		const wrongType = prog((q) =>
			q.nodes.push({
				id: "n2",
				type: "decide.choice",
				x: 0,
				y: 0,
				fields: { instructions: 7, options: ["a", "b"] },
			}),
		);
		expect(codes(wrongType)).toContain("E_DECIDE_INSTRUCTIONS");
		// Filled in: clean.
		const ok = prog((q) =>
			q.nodes.push({
				id: "n2",
				type: "decide.noul",
				x: 0,
				y: 0,
				fields: { instructions: "is the tower safe?" },
			}),
		);
		expect(codes(ok)).toEqual([]);
	});

	it("mirrors E_DECIDE_OPTIONS (count, then shape/unique)", () => {
		const mk = (options: unknown): ProgramJson =>
			prog((q) =>
				q.nodes.push({
					id: "n2",
					type: "decide.choice",
					x: 0,
					y: 0,
					fields: { instructions: "how?", options } as never,
				}),
			);
		// Missing / non-list reads "got none" — the module's catch-all arm.
		expect(codes(mk(undefined))).toContain("E_DECIDE_OPTIONS");
		const noneIssue = validate(mk(undefined), "x").find(
			(i) => i.code === "E_DECIDE_OPTIONS",
		);
		expect(noneIssue?.message).toContain("got none");
		// Counts outside 2–4 carry the count.
		const one = validate(mk(["solo"]), "x").find(
			(i) => i.code === "E_DECIDE_OPTIONS",
		);
		expect(one?.message).toBe("decide.choice needs 2–4 options (got 1)");
		const five = validate(mk(["a", "b", "c", "d", "e"]), "x").find(
			(i) => i.code === "E_DECIDE_OPTIONS",
		);
		expect(five?.message).toBe("decide.choice needs 2–4 options (got 5)");
		// Valid count but empty or duplicate options: the shape refusal.
		const emptyOpt = validate(mk(["a", ""]), "x").find(
			(i) => i.code === "E_DECIDE_OPTIONS",
		);
		expect(emptyOpt?.message).toBe(
			"decide.choice options must be non-empty and distinct strings",
		);
		const dup = validate(mk(["a", "a"]), "x").find(
			(i) => i.code === "E_DECIDE_OPTIONS",
		);
		expect(dup?.message).toBe(
			"decide.choice options must be non-empty and distinct strings",
		);
		// 2 valid options: clean.
		expect(codes(mk(["press", "hold"]))).toEqual([]);
	});

	it("mirrors E_DECIDE_SCALE (ordered finite bounds; missing reads 0)", () => {
		const mk = (fields: Record<string, unknown>): ProgramJson =>
			prog((q) =>
				q.nodes.push({
					id: "n2",
					type: "decide.score",
					x: 0,
					y: 0,
					fields: fields as never,
				}),
			);
		const inverted = validate(
			mk({ instructions: "rate", min: 5, max: -1 }),
			"x",
		);
		expect(inverted.map((i) => i.code)).toContain("E_DECIDE_SCALE");
		expect(inverted.find((i) => i.code === "E_DECIDE_SCALE")?.message).toBe(
			"decide.score scale must be ordered bounds min < max (got 5 … -1)",
		);
		// Equal bounds refuse; missing bounds read the module's 0 fallback.
		expect(codes(mk({ instructions: "rate", min: 3, max: 3 }))).toContain(
			"E_DECIDE_SCALE",
		);
		expect(codes(mk({ instructions: "rate" }))).toContain("E_DECIDE_SCALE");
		const bad = mk({ instructions: "rate", min: 1, max: Number.NaN });
		expect(codes(bad)).toContain("E_DECIDE_SCALE");
		// Ordered bounds: clean.
		expect(codes(mk({ instructions: "rate", min: 0, max: 10 }))).toEqual([]);
	});

	it("accepts option exec outs and refuses non-option pins (compile.rs's synthesized outs)", () => {
		const choice = {
			id: "n2",
			type: "decide.choice",
			x: 0,
			y: 0,
			fields: { instructions: "how?", options: ["press", "hold"] },
		};
		const wired = prog((q) => {
			q.nodes.push(choice);
			q.nodes.push({ id: "n3", type: "flow.fire", x: 0, y: 0 });
			q.edges.push(
				{ from: { node: "n1", pin: "next" }, to: { node: "n2", pin: "in" } },
				{ from: { node: "n2", pin: "press" }, to: { node: "n3", pin: "in" } },
			);
		});
		expect(codes(wired)).toEqual([]);
		// An out named by nothing configured is a bad pin, like the module.
		const phantom = prog((q) => {
			q.nodes.push(choice);
			q.nodes.push({ id: "n3", type: "flow.fire", x: 0, y: 0 });
			q.edges.push({
				from: { node: "n2", pin: "retreat" },
				to: { node: "n3", pin: "in" },
			});
		});
		expect(codes(phantom)).toContain("E_BAD_PIN");
		// Two wires off one option out is the exec multi-out refusal.
		const multi = prog((q) => {
			q.nodes.push(choice);
			q.nodes.push(
				{ id: "n3", type: "flow.fire", x: 0, y: 0 },
				{ id: "n4", type: "flow.rotate", x: 0, y: 0, fields: {} },
			);
			q.edges.push(
				{ from: { node: "n2", pin: "press" }, to: { node: "n3", pin: "in" } },
				{ from: { node: "n2", pin: "press" }, to: { node: "n4", pin: "in" } },
			);
		});
		expect(codes(multi)).toContain("E_MULTI_OUT");
	});

	it("flags str/strlist field shapes with the E_FIELD vocabulary", () => {
		const badInstructions = prog((q) =>
			q.nodes.push({
				id: "n2",
				type: "decide.noul",
				x: 0,
				y: 0,
				fields: { instructions: 42 },
			}),
		);
		const issues = validate(badInstructions, JSON.stringify(badInstructions));
		expect(issues.map((i) => i.code)).toContain("E_FIELD");
		const badOptions = prog((q) =>
			q.nodes.push({
				id: "n2",
				type: "decide.choice",
				x: 0,
				y: 0,
				fields: { instructions: "q", options: "two" },
			}),
		);
		const optionIssues = validate(badOptions, JSON.stringify(badOptions));
		expect(optionIssues.map((i) => i.code)).toContain("E_FIELD");
	});

	it("sorts per-node errors before program-level ones", () => {
		const p = prog((q) => q.nodes.push({ id: "n2", type: "nope", x: 0, y: 0 }));
		const issues = validate({ ...p, edges: "x" }, JSON.stringify(p));
		expect(issues[issues.length - 1].code).toBe("E_MALFORMED");
	});
});
