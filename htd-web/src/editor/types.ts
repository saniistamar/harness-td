// The program data model, mirrored from htd-spacetime/src/language/types.rs
// and the 001 prototype: plain JSON the module validates, stores, interprets.

export const PROGRAM_VERSION = 1;
/** Validator cap — mirror of types.rs MAX_NODES. */
export const MAX_NODES = 256;
/** Reducer payload cap — mirror of reducers.rs MAX_PROGRAM_BYTES. */
export const MAX_PROGRAM_BYTES = 65_536;

/** What a pin carries: an exec edge, a number, a bool, a weapon descriptor,
 *  or "any" — value.if's polymorphic pins (the server resolves them to one
 *  shared value type at compile). Mirror of types.rs PinKind. */
export type PinKind = "exec" | "number" | "bool" | "weapon" | "any";
export type FieldValue = number | string | boolean | string[];

export interface PinRef {
	node: string;
	pin: string;
}

export interface EdgeJson {
	from: PinRef;
	to: PinRef;
}

export interface NodeJson {
	id: string;
	type: string;
	x: number;
	y: number;
	fields?: Record<string, FieldValue>;
}

export interface ProgramJson {
	version: number;
	nodes: NodeJson[];
	edges: EdgeJson[];
}

export interface PinDef {
	name: string;
	label: string;
	kind: PinKind;
	dir: "in" | "out";
	/** Input pins with literal:true also accept a literal value (wire overrides). */
	literal?: boolean;
}

export interface FieldDef {
	key: string;
	label: string;
	/** "str" — free string (`instructions`); "strlist" — list of strings
	 *  (`decide.choice` options); both mirror the module's FieldKind. */
	kind: "number" | "bool" | "enum" | "str" | "strlist";
	options?: string[];
	default: FieldValue;
}

export interface NodeType {
	key: string;
	group: "flow" | "value";
	label: string;
	/** Intrinsic tick cost for flow nodes; wait/move derive cost from inputs. */
	ticks?: number;
	pins: PinDef[];
	fields?: FieldDef[];
}

/** A light client-side pre-check issue; the server's refusal remains authority. */
export interface Issue {
	code: string;
	message: string;
	nodeId?: string;
}

export function emptyProgram(): ProgramJson {
	return { version: PROGRAM_VERSION, nodes: [], edges: [] };
}
