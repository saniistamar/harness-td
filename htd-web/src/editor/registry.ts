// The node catalogue. data/game/nodes.json is the authority for the
// authored catalog (018 D7); this table carries the 002/006 runtime shape
// the module compiles, and rust_snapshot.json keeps only the module's code
// constants. registry.test.ts pins this table against the catalog and
// names the 014 additions.

import type { FieldValue, NodeType, PinDef } from "./types";

export const START = "flow.start";
export const ROTATE = "flow.rotate";
export const FIRE = "flow.fire";
export const WAIT = "flow.wait";
export const IF = "flow.if";
export const MOVE = "flow.move";
export const INIT = "flow.init";
export const TARGET = "flow.target";
/** The typed conditional value (016 D7): its branches share one value type. */
export const IF_VALUE = "value.if";

// The decide family (006 D3): flow nodes that consult the oracle queue.
export const DECIDE_NOUL = "decide.noul";
export const DECIDE_CHOICE = "decide.choice";
export const DECIDE_SCORE = "decide.score";
export const DECISION = "value.decision";

/** The descriptor node keys — one per weapon family (018 P4.3); the family
 *  is the key suffix and weapons.json carries the record each outputs. */
export const WEAPON_DESCRIPTORS = [
	"weapon.beam",
	"weapon.bullet",
	"weapon.wave",
	"weapon.grenade",
] as const;

/** flow.target's policy modes (016 D2) — the test pins the data's options. */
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
const weaponIn: PinDef = {
	name: "weapon",
	label: "weapon",
	kind: "weapon",
	dir: "in",
};
const numOut: PinDef = { name: "out", label: "", kind: "number", dir: "out" };
const boolOut: PinDef = { name: "out", label: "", kind: "bool", dir: "out" };
const weaponOut: PinDef = {
	name: "out",
	label: "",
	kind: "weapon",
	dir: "out",
};
/** value.if's polymorphic pins — the server resolves the shared type. */
const anyIn = (name: string, label = name): PinDef => ({
	name,
	label,
	kind: "any",
	dir: "in",
	literal: true,
});
const anyOut: PinDef = { name: "out", label: "", kind: "any", dir: "out" };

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
		pins: [execIn, weaponIn, execNext],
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
	// Tick-free (018 P4.1, 016 D1): value nodes price no ticks — they are
	// pure functions evaluated at the consuming flow node's entry. No
	// `ticks` field at all; the cost badge carries nothing.
	{
		key: "value.constant",
		group: "value",
		label: "constant",
		pins: [numOut],
		fields: [{ key: "value", label: "value", kind: "number", default: 0 }],
	},
	{
		key: "value.heading",
		group: "value",
		label: "heading",
		pins: [numOut],
	},
	{
		key: "value.bearing",
		group: "value",
		label: "bearing",
		pins: [numOut],
	},
	{
		key: "value.lead",
		group: "value",
		label: "lead",
		pins: [weaponIn, numOut],
	},
	{
		key: "value.distance",
		group: "value",
		label: "distance",
		pins: [numOut],
	},
	{
		key: "value.count",
		group: "value",
		label: "count",
		pins: [numOut],
	},
	{
		key: "value.tick",
		group: "value",
		label: "tick",
		pins: [numOut],
	},
	{
		key: "value.resource",
		group: "value",
		label: "resource",
		pins: [numOut],
	},
	{
		key: "value.random",
		group: "value",
		label: "random",
		pins: [numIn("min"), numIn("max"), numOut],
	},
	{
		key: "value.add",
		group: "value",
		label: "add",
		pins: [numIn("a"), numIn("b"), numOut],
	},
	{
		key: "value.sub",
		group: "value",
		label: "sub",
		pins: [numIn("a"), numIn("b"), numOut],
	},
	{
		key: "value.mul",
		group: "value",
		label: "mul",
		pins: [numIn("a"), numIn("b"), numOut],
	},
	{
		key: "value.div",
		group: "value",
		label: "div",
		pins: [numIn("a"), numIn("b"), numOut],
	},
	{
		key: "value.mod",
		group: "value",
		label: "mod",
		pins: [numIn("a"), numIn("b"), numOut],
	},
	{
		key: "value.lt",
		group: "value",
		label: "<",
		pins: [numIn("a"), numIn("b"), boolOut],
	},
	{
		key: "value.gt",
		group: "value",
		label: ">",
		pins: [numIn("a"), numIn("b"), boolOut],
	},
	{
		key: "value.eq",
		group: "value",
		label: "=",
		pins: [numIn("a"), numIn("b"), boolOut],
	},
	{
		key: "value.and",
		group: "value",
		label: "and",
		pins: [boolIn("a"), boolIn("b"), boolOut],
	},
	{
		key: "value.or",
		group: "value",
		label: "or",
		pins: [boolIn("a"), boolIn("b"), boolOut],
	},
	{
		key: "value.not",
		group: "value",
		label: "not",
		pins: [boolIn("a"), boolOut],
	},
	// The typed conditional (016 D7): both branches share one value type —
	// number, bool or weapon — resolved at compile; both evaluate at the
	// capture. The `any` pins are the seam.
	{
		key: IF_VALUE,
		group: "value",
		label: "if",
		pins: [boolIn("cond"), anyIn("then"), anyIn("else"), anyOut],
	},
	// The weapon descriptors (016 D5, 018 P4.3): constants over the weapon
	// catalog — the family's record, output as a value.
	{
		key: "weapon.beam",
		group: "value",
		label: "beam",
		pins: [weaponOut],
	},
	{
		key: "weapon.bullet",
		group: "value",
		label: "bullet",
		pins: [weaponOut],
	},
	{
		key: "weapon.wave",
		group: "value",
		label: "wave",
		pins: [weaponOut],
	},
	{
		key: "weapon.grenade",
		group: "value",
		label: "grenade",
		pins: [weaponOut],
	},
	// The selected enemy's tag read (016 D6) — a bool over the language's
	// Tag variants; false when the policy selects no enemy (016 D8).
	{
		key: "value.target_tag",
		group: "value",
		label: "target tag",
		pins: [boolOut],
		fields: [
			{
				key: "tag",
				label: "tag",
				kind: "enum",
				options: [
					"fast",
					"single",
					"thin",
					"slow",
					"heavy",
					"shield",
					"beamResistant",
				],
				default: "fast",
			},
		],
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
