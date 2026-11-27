// The node catalogue. htd-kernel is the authority for the authored
// content; this table carries the 002/006 runtime shape, which the module
// mirrors into rust_snapshot.json. The kernel's content.json is the design
// catalog; the snapshot is the runtime mirror. registry.test.ts pins the
// shared keys against both and names the 014 additions.

import type { FieldValue, NodeType, PinDef } from "./types";

export const START = "flow.start";
export const ROTATE = "flow.rotate";
export const FIRE = "flow.fire";
export const WAIT = "flow.wait";
export const IF = "flow.if";
export const MOVE = "flow.move";
export const INIT = "flow.init";
export const TARGET = "flow.target";

// The decide family (006 D3): flow nodes that consult the oracle queue.
export const DECIDE_NOUL = "decide.noul";
export const DECIDE_CHOICE = "decide.choice";
export const DECIDE_SCORE = "decide.score";
export const DECISION = "value.decision";

export const PROJECTILES = ["bolt", "shell", "beam"] as const;
export const TARGET_MODES = ["nearest", "strongest", "advanced"] as const;

const execIn: PinDef = { name: "in", label: "", kind: "exec", dir: "in" };
const execNext: PinDef = { name: "next", label: "", kind: "exec", dir: "out" };
const numIn = (name: string, label = name): PinDef => ({
	name,
	label,
	kind: "number",
	dir: "in",
	literal: true,
});
const boolIn = (name: string, label = name): PinDef => ({
	name,
	label,
	kind: "bool",
	dir: "in",
	literal: true,
});
const numOut: PinDef = { name: "out", label: "", kind: "number", dir: "out" };
const boolOut: PinDef = { name: "out", label: "", kind: "bool", dir: "out" };

export const NODE_TYPES: NodeType[] = [
	// ---- flow ----
	{ key: START, group: "flow", label: "start", ticks: 0, pins: [execNext] },
	{
		key: ROTATE,
		group: "flow",
		label: "rotate",
		ticks: 6,
		pins: [execIn, numIn("deg"), execNext],
	},
	{
		key: FIRE,
		group: "flow",
		label: "fire",
		ticks: 4,
		pins: [execIn, execNext],
		fields: [
			{
				key: "projectile",
				label: "type",
				kind: "enum",
				options: [...PROJECTILES],
				default: "bolt",
			},
		],
	},
	{
		key: WAIT,
		group: "flow",
		label: "wait",
		pins: [execIn, numIn("t"), execNext],
	},
	{
		key: IF,
		group: "flow",
		label: "if",
		ticks: 1,
		pins: [
			execIn,
			boolIn("cond"),
			{ name: "true", label: "true", kind: "exec", dir: "out" },
			{ name: "false", label: "false", kind: "exec", dir: "out" },
		],
	},
	{
		key: MOVE,
		group: "flow",
		label: "move",
		pins: [execIn, numIn("x"), numIn("y"), execNext],
	},
	{
		key: INIT,
		group: "flow",
		label: "init latch",
		ticks: 1,
		pins: [
			execIn,
			execNext,
			{ name: "after", label: "after", kind: "exec", dir: "out" },
		],
	},
	{
		key: TARGET,
		group: "flow",
		label: "target",
		ticks: 1,
		pins: [execIn, execNext],
		fields: [
			{
				key: "mode",
				label: "mode",
				kind: "enum",
				options: [...TARGET_MODES],
				default: "nearest",
			},
		],
	},
	// ---- value ----
	{
		key: "value.constant",
		group: "value",
		label: "constant",
		ticks: 1,
		pins: [numOut],
		fields: [{ key: "value", label: "value", kind: "number", default: 0 }],
	},
	{
		key: "value.heading",
		group: "value",
		label: "heading",
		ticks: 1,
		pins: [numOut],
	},
	{
		key: "value.bearing",
		group: "value",
		label: "bearing",
		ticks: 1,
		pins: [numOut],
	},
	{
		key: "value.lead",
		group: "value",
		label: "lead",
		ticks: 1,
		pins: [numOut],
		fields: [
			{
				key: "projectile",
				label: "type",
				kind: "enum",
				options: [...PROJECTILES],
				default: "bolt",
			},
		],
	},
	{
		key: "value.distance",
		group: "value",
		label: "distance",
		ticks: 1,
		pins: [numOut],
	},
	{
		key: "value.count",
		group: "value",
		label: "count",
		ticks: 1,
		pins: [numOut],
	},
	{
		key: "value.tick",
		group: "value",
		label: "tick",
		ticks: 1,
		pins: [numOut],
	},
	{
		key: "value.resource",
		group: "value",
		label: "resource",
		ticks: 1,
		pins: [numOut],
	},
	{
		key: "value.random",
		group: "value",
		label: "random",
		ticks: 1,
		pins: [numIn("min"), numIn("max"), numOut],
	},
	{
		key: "value.add",
		group: "value",
		label: "add",
		ticks: 1,
		pins: [numIn("a"), numIn("b"), numOut],
	},
	{
		key: "value.sub",
		group: "value",
		label: "sub",
		ticks: 1,
		pins: [numIn("a"), numIn("b"), numOut],
	},
	{
		key: "value.mul",
		group: "value",
		label: "mul",
		ticks: 1,
		pins: [numIn("a"), numIn("b"), numOut],
	},
	{
		key: "value.div",
		group: "value",
		label: "div",
		ticks: 1,
		pins: [numIn("a"), numIn("b"), numOut],
	},
	{
		key: "value.mod",
		group: "value",
		label: "mod",
		ticks: 1,
		pins: [numIn("a"), numIn("b"), numOut],
	},
	{
		key: "value.lt",
		group: "value",
		label: "<",
		ticks: 1,
		pins: [numIn("a"), numIn("b"), boolOut],
	},
	{
		key: "value.gt",
		group: "value",
		label: ">",
		ticks: 1,
		pins: [numIn("a"), numIn("b"), boolOut],
	},
	{
		key: "value.eq",
		group: "value",
		label: "=",
		ticks: 1,
		pins: [numIn("a"), numIn("b"), boolOut],
	},
	{
		key: "value.and",
		group: "value",
		label: "and",
		ticks: 1,
		pins: [boolIn("a"), boolIn("b"), boolOut],
	},
	{
		key: "value.or",
		group: "value",
		label: "or",
		ticks: 1,
		pins: [boolIn("a"), boolIn("b"), boolOut],
	},
	{
		key: "value.not",
		group: "value",
		label: "not",
		ticks: 1,
		pins: [boolIn("a"), boolOut],
	},
	// ---- decide (006 D3): the oracle queue family, tick cost 40 ----
	// Yes/no through the queue; the captured a/b pins serialize into the
	// request's state string; unanswered past the timeout the answer is a
	// hidden-stream fallback bit.
	{
		key: DECIDE_NOUL,
		group: "flow",
		label: "decide yes/no",
		ticks: 40,
		pins: [
			execIn,
			numIn("a"),
			numIn("b"),
			{ name: "true", label: "true", kind: "exec", dir: "out" },
			{ name: "false", label: "false", kind: "exec", dir: "out" },
		],
		fields: [{ key: "instructions", label: "ask", kind: "str", default: "" }],
	},
	// One-of-N: 2–4 configured options; the exec outs are named by the
	// options themselves and the editor renders them from the node's
	// configured options (pinsFor), mirroring the module's synthesized outs.
	{
		key: DECIDE_CHOICE,
		group: "flow",
		label: "decide choice",
		ticks: 40,
		pins: [execIn],
		fields: [
			{ key: "instructions", label: "ask", kind: "str", default: "" },
			{ key: "options", label: "options", kind: "strlist", default: [] },
		],
	},
	// Scale question: min/max config fields; the answer reads later through
	// value.decision (last-writer-wins per module). One exec out.
	{
		key: DECIDE_SCORE,
		group: "flow",
		label: "decide score",
		ticks: 40,
		pins: [execIn, execNext],
		fields: [
			{ key: "instructions", label: "ask", kind: "str", default: "" },
			{ key: "min", label: "min", kind: "number", default: 0 },
			{ key: "max", label: "max", kind: "number", default: 10 },
		],
	},
	// The last decision the module received (jev, fallback, or timeout).
	{
		key: DECISION,
		group: "value",
		label: "decision",
		ticks: 1,
		pins: [numOut],
	},
];

export function nodeType(key: string): NodeType {
	const def = NODE_TYPES.find((t) => t.key === key);
	if (!def) throw new Error(`unknown node type ${key}`);
	return def;
}

/** Mirror of registry.rs `is_decide` — the whole decide.* family. */
export function isDecide(key: string): boolean {
	return key.startsWith("decide.");
}

/** The exec outs of a decide.choice node are named by its configured options
 *  and synthesized at compile (compile.rs resolves static pins first, then
 *  the options). This mirror feeds the palette, the wire editor, and the
 *  validator's pin lookup — nothing wires a pin the module would refuse. */
export function pinsFor(
	def: NodeType,
	fields?: Record<string, FieldValue>,
): PinDef[] {
	if (def.key !== DECIDE_CHOICE) return def.pins;
	const opts = fields?.options;
	if (!Array.isArray(opts)) return def.pins;
	return [
		...def.pins,
		...opts
			.filter((o): o is string => typeof o === "string" && o !== "")
			.map((o) => ({
				name: o,
				label: o,
				kind: "exec" as const,
				dir: "out" as const,
			})),
	];
}

/** Default literal value for an unwired literal input pin — mirror of the
 * server's fallbacks (types.rs LITERAL_FALLBACK_NUM=0, bool pins read false;
 * `t` reads 1 tick, `max` reads 100 like the prototype's editor). */
export function literalDefault(
	typeKey: string,
	pinName: string,
): number | boolean {
	const def = nodeType(typeKey);
	const pin = def.pins.find((p) => p.name === pinName);
	if (pinName === "t") return 1;
	if (pinName === "max") return 100;
	return pin?.kind === "bool" ? false : 0;
}
