// The node catalogue. data/game/nodes.json is the authority for the
// authored catalog (019 D7); this table carries the 002/006 runtime shape
// the sim compiles, and rust_snapshot.json keeps only the sim's code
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

/** The descriptor node keys — one per weapon family (019 P4.3); the family
 *  is the key suffix and weapons.json carries the record each outputs. */
export const WEAPON_DESCRIPTORS = [
	"weapon.beam",
	"weapon.bullet",
	"weapon.wave",
	"weapon.grenade",
] as const;

/** flow.target's policy modes (016 D2) — the test pins the data's options. */
export const TARGET_MODES = ["nearest", "strongest", "advanced"] as const;

/** The human line behind each node's hover card. One sentence per key;
 *  the registry test keeps the catalogue covered. */
export const NODE_DESCRIPTIONS: Readonly<Record<string, string>> = {
	"flow.start":
		"The program's first step. It runs once each time the tower starts its turn.",
	"flow.rotate": "Turns the tower by the given degrees before the next step.",
	"flow.fire": "Fires the wired weapon along the tower's current aim.",
	"flow.wait": "Pauses for the given number of ticks, then continues.",
	"flow.if": "Takes the true or false path of a condition.",
	"flow.move": "Moves the tower by the given offset; the arena clamps it.",
	"flow.init":
		"Runs the next step once per load, then takes the after path on later turns.",
	"flow.target":
		"Picks the enemy to aim at: nearest, strongest, or closest to the Core.",
	"value.constant": "A number you type. Useful as a threshold or an offset.",
	"value.heading": "The tower's current facing, in degrees.",
	"value.bearing":
		"The direction from the tower to the selected enemy, in degrees.",
	"value.lead": "Aim ahead of a moving enemy for the wired weapon.",
	"value.distance":
		"The distance from the tower to the selected enemy; infinite with no target.",
	"value.count": "How many enemies are on the field.",
	"value.tick": "The world's current tick.",
	"value.resource": "The tower owner's credit balance.",
	"value.random": "A fresh random number between the two bounds.",
	"value.add": "The sum of two numbers.",
	"value.sub": "The first number minus the second.",
	"value.mul": "The product of two numbers.",
	"value.div":
		"The first number divided by the second; zero is refused at load.",
	"value.mod": "The remainder after dividing the first number by the second.",
	"value.lt": "True when the first number is less than the second.",
	"value.gt": "True when the first number is greater than the second.",
	"value.eq": "True when the two numbers are equal.",
	"value.and": "True only when both conditions are true.",
	"value.or": "True when either condition is true.",
	"value.not": "Flips a condition.",
	"value.if": "Chooses one of two values from a condition.",
	"weapon.beam": "A beam weapon. Wire it into fire or lead.",
	"weapon.bullet": "A bullet weapon. Wire it into fire or lead.",
	"weapon.wave": "A wave weapon. Wire it into fire or lead.",
	"weapon.grenade": "A grenade weapon. Wire it into fire or lead.",
	"value.target_tag": "True when the selected enemy carries the chosen tag.",
};

export const nodeDescription = (key: string): string =>
	NODE_DESCRIPTIONS[key] ?? "";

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
/** value.if's polymorphic pins — the service resolves the shared type. */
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
	// Tick-free (019 P4.1, 016 D1): value nodes price no ticks — they are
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
	// The weapon descriptors (016 D5, 019 P4.3): constants over the weapon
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
];

export function nodeType(key: string): NodeType {
	const def = NODE_TYPES.find((t) => t.key === key);
	if (!def) throw new Error(`unknown node type ${key}`);
	return def;
}

/** The node's pins; the catalog is static. */
export function pinsFor(
	def: NodeType,
	_fields?: Record<string, FieldValue>,
): PinDef[] {
	return def.pins;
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
