// Light client pre-checks — instant feedback while typing. The Rust
// reducer (`htd-spacetime/src/language/compile.rs`) is the validation
// authority: it owns accept/refuse, and every check here mirrors one of its
// refusal codes so the editor can highlight offenders before the round-trip.
// W5: the value-cycle DFS pre-check exists client-side, and wired-b
// accounting counts RAW edges (exactly compile.rs's `p.edges.iter().any`),
// so the editor flags precisely what the server would.

import {
	DECIDE_CHOICE,
	DECIDE_SCORE,
	isDecide,
	nodeType,
	pinsFor,
} from "./registry";
import type {
	EdgeJson,
	Issue,
	NodeJson,
	NodeType,
	PinDef,
	ProgramJson,
} from "./types";
import { MAX_NODES, MAX_PROGRAM_BYTES, PROGRAM_VERSION } from "./types";

function checkNode(id: string, n: NodeJson, errors: Issue[]): void {
	let def: NodeType;
	try {
		def = nodeType(n.type);
	} catch {
		errors.push({
			code: "E_UNKNOWN_NODE",
			message: `unknown node type ${n.type}`,
			nodeId: id,
		});
		return;
	}
	for (const f of def.fields ?? []) {
		const v = n.fields?.[f.key];
		if (v === undefined) continue;
		const bad =
			f.kind === "enum"
				? typeof v !== "string" || !f.options?.includes(v)
				: f.kind === "number"
					? typeof v !== "number" || !Number.isFinite(v)
					: f.kind === "str"
						? typeof v !== "string"
						: f.kind === "strlist"
							? !Array.isArray(v)
							: typeof v !== "boolean";
		if (bad) {
			errors.push({
				code: "E_FIELD",
				message: `field ${f.key} has the wrong type`,
				nodeId: id,
			});
		}
	}
	// Decide rules (006 P4a), mirrored from compile.rs's decide block — the
	// module is the authority; the codes and order match its refusals.
	// instructions non-empty on the whole family (a non-string reads empty
	// there: `.map(as_str).unwrap_or("")`).
	if (isDecide(def.key)) {
		const ins = n.fields?.instructions;
		if (typeof ins !== "string" || ins === "") {
			errors.push({
				code: "E_DECIDE_INSTRUCTIONS",
				message:
					"instructions must be a non-empty string — the question the oracle is asked",
				nodeId: id,
			});
		}
	}
	if (def.key === DECIDE_CHOICE) {
		const opts = n.fields?.options;
		if (!Array.isArray(opts)) {
			errors.push({
				code: "E_DECIDE_OPTIONS",
				message: "decide.choice needs 2–4 options (got none)",
				nodeId: id,
			});
		} else {
			const countOk = opts.length >= 2 && opts.length <= 4;
			const shapeOk = opts.every((o) => typeof o === "string" && o !== "");
			const uniqueOk =
				new Set(opts.filter((o) => typeof o === "string")).size === opts.length;
			if (!countOk) {
				errors.push({
					code: "E_DECIDE_OPTIONS",
					message: `decide.choice needs 2–4 options (got ${opts.length})`,
					nodeId: id,
				});
			} else if (!shapeOk || !uniqueOk) {
				errors.push({
					code: "E_DECIDE_OPTIONS",
					message:
						"decide.choice options must be non-empty and distinct strings",
					nodeId: id,
				});
			}
		}
	}
	if (def.key === DECIDE_SCORE) {
		// Missing bounds read 0 like the module's field_num_val fallback.
		const num = (key: string): number => {
			const v = n.fields?.[key];
			return typeof v === "number" && Number.isFinite(v) ? v : 0;
		};
		const min = num("min");
		const max = num("max");
		if (!(Number.isFinite(min) && Number.isFinite(max) && min < max)) {
			errors.push({
				code: "E_DECIDE_SCALE",
				message: `decide.score scale must be ordered bounds min < max (got ${min} … ${max})`,
				nodeId: id,
			});
		}
	}
	for (const p of def.pins) {
		if (p.dir !== "in" || !p.literal) continue;
		const v = n.fields?.[p.name];
		if (v === undefined) continue;
		const ok =
			p.kind === "bool"
				? typeof v === "boolean"
				: p.kind === "any"
					? typeof v === "boolean" ||
						(typeof v === "number" && Number.isFinite(v))
					: p.kind === "weapon" || p.kind === "exec"
						? false
						: typeof v === "number" && Number.isFinite(v);
		if (!ok) {
			errors.push({
				code: "E_LITERAL",
				message: `input ${p.name} has the wrong literal type`,
				nodeId: id,
			});
		}
	}
}

/** W5: mirror of compile.rs's iterative value-cycle DFS — value edges carry
 *  flow from a producer into a consumer input; a cycle hangs the capture, so
 *  the server refuses it (E_CYCLE) and the editor flags it before the push. */
function findValueCycle(
	prog: ProgramJson,
	byId: Map<string, NodeJson>,
	errors: Issue[],
): void {
	// value edges: both endpoints exist, pins exist with in/out dirs, kinds
	// match, and the pin kind is NOT exec — exactly the edges compile.rs
	// feeds its adjacency with.
	const adj = new Map<string, string[]>();
	for (const e of prog.edges as EdgeJson[]) {
		const from = byId.get(e.from?.node ?? "");
		const to = byId.get(e.to?.node ?? "");
		if (!from || !to) continue;
		let fp: PinDef | undefined;
		let tp: PinDef | undefined;
		try {
			fp = pinsFor(nodeType(from.type), from.fields).find(
				(q) => q.name === e.from.pin,
			);
			tp = pinsFor(nodeType(to.type), to.fields).find(
				(q) => q.name === e.to.pin,
			);
		} catch {
			continue; // unknown node type: reported by the node pass, not here
		}
		if (!fp || !tp) continue;
		if (fp.dir !== "out" || tp.dir !== "in") continue;
		if (fp.kind === "exec" || tp.kind === "exec") continue;
		if (fp.kind !== tp.kind && fp.kind !== "any" && tp.kind !== "any") continue;
		const list = adj.get(e.from.node) ?? [];
		list.push(e.to.node);
		adj.set(e.from.node, list);
	}

	// 0 unvisited, 1 in-stack, 2 done — iterative DFS, one error per root.
	const state = new Map<string, 0 | 1 | 2>();
	for (const id of byId.keys()) {
		if ((state.get(id) ?? 0) !== 0) continue;
		const stack: Array<[string, number]> = [[id, 0]];
		state.set(id, 1);
		while (stack.length > 0) {
			const [cur, childIdx] = stack[stack.length - 1]!;
			const children = adj.get(cur) ?? [];
			if (childIdx >= children.length) {
				state.set(cur, 2);
				stack.pop();
				continue;
			}
			stack[stack.length - 1]![1] += 1;
			const next = children[childIdx]!;
			const st = state.get(next) ?? 0;
			if (st === 1) {
				errors.push({
					code: "E_CYCLE",
					message: `value graph has a cycle through ${next}`,
					nodeId: next,
				});
				break;
			}
			if (st === 0) {
				state.set(next, 1);
				stack.push([next, 0]);
			}
		}
	}
}

export function validate(p: unknown, raw?: string): Issue[] {
	const errors: Issue[] = [];
	if (!p || typeof p !== "object") {
		return [
			{
				code: "E_MALFORMED",
				message: "program must be valid JSON ({version:1, nodes[], edges[]})",
			},
		];
	}
	const prog = p as ProgramJson;
	if (prog.version !== PROGRAM_VERSION) {
		return [
			{
				code: "E_VERSION",
				message: `program version must be ${PROGRAM_VERSION}`,
			},
		];
	}
	if (!Array.isArray(prog.nodes) || !Array.isArray(prog.edges)) {
		return [
			{
				code: "E_MALFORMED",
				message: "program must be valid JSON ({version:1, nodes[], edges[]})",
			},
		];
	}
	if (prog.nodes.length > MAX_NODES) {
		errors.push({
			code: "E_TOO_LARGE",
			message: `program has ${prog.nodes.length} nodes (max ${MAX_NODES})`,
		});
	}
	if (typeof raw === "string" && raw.length > MAX_PROGRAM_BYTES) {
		errors.push({
			code: "E_TOO_LARGE",
			message: `program is ${raw.length} bytes (max ${MAX_PROGRAM_BYTES})`,
		});
	}

	const byId = new Map<string, NodeJson>();
	let starts = 0;
	for (const n of prog.nodes) {
		if (!n || typeof n.id !== "string" || typeof n.type !== "string") {
			errors.push({
				code: "E_MALFORMED",
				message: "node needs an id and a type",
			});
			continue;
		}
		if (byId.has(n.id)) {
			errors.push({
				code: "E_DUP_ID",
				message: `duplicate node id ${n.id}`,
				nodeId: n.id,
			});
			continue;
		}
		byId.set(n.id, n);
		if (n.type === "flow.start") starts++;
		checkNode(n.id, n, errors);
	}
	if (starts !== 1) {
		errors.push({
			code: "E_START_COUNT",
			message: `program needs exactly one start node (found ${starts})`,
		});
	}

	// W5: wired-b accounting counts RAW edges — exactly compile.rs's
	// `p.edges.iter().any(|e| e.to.node == id && e.to.pin == "b")` — before
	// any per-edge validity filtering, so a div/mod with any wire into b is
	// clear of E_DIV_ZERO here exactly when it is on the server.
	const wiredB = new Set<string>();
	for (const e of prog.edges as EdgeJson[]) {
		if (e?.to?.pin === "b") wiredB.add(e.to.node);
	}

	const execOutCount = new Map<string, number>();
	const valueInCount = new Map<string, number>();
	for (const e of prog.edges as EdgeJson[]) {
		const from = byId.get(e.from?.node ?? "");
		const to = byId.get(e.to?.node ?? "");
		if (!from || !to) {
			errors.push({
				code: "E_BAD_PIN",
				message: `edge references missing node (${e.from?.node} -> ${e.to?.node})`,
			});
			continue;
		}
		const fp = pinsFor(nodeType(from.type), from.fields).find(
			(q) => q.name === e.from.pin,
		);
		const tp = pinsFor(nodeType(to.type), to.fields).find(
			(q) => q.name === e.to.pin,
		);
		if (fp?.dir !== "out") {
			errors.push({
				code: "E_BAD_PIN",
				message: `bad source pin ${e.from.node}.${e.from.pin}`,
				nodeId: e.from.node,
			});
			continue;
		}
		if (tp?.dir !== "in") {
			errors.push({
				code: "E_BAD_PIN",
				message: `bad target pin ${e.to.node}.${e.to.pin}`,
				nodeId: e.to.node,
			});
			continue;
		}
		// The light pre-check keeps the module's refusal shape: static kinds
		// must match; "any" (value.if's pins) is compatible with any value
		// kind — the server resolves the shared type and owns the refusal.
		const kindCompatible =
			fp.kind === tp.kind ||
			fp.kind === "any" ||
			tp.kind === "any";
		if (!kindCompatible) {
			errors.push({
				code: "E_KIND_MISMATCH",
				message: `pin kind mismatch: ${fp.kind} -> ${tp.kind} (${e.from.node}.${e.from.pin} -> ${e.to.node}.${e.to.pin})`,
				nodeId: e.from.node,
			});
			continue;
		}
		if (fp.kind === "exec") {
			if (e.from.node === e.to.node) {
				errors.push({
					code: "E_SELF_LOOP",
					message: `exec self-loop on ${e.from.node}`,
					nodeId: e.from.node,
				});
			}
			const key = `${e.from.node}.${e.from.pin}`;
			execOutCount.set(key, (execOutCount.get(key) ?? 0) + 1);
		} else {
			const key = `${e.to.node}.${e.to.pin}`;
			valueInCount.set(key, (valueInCount.get(key) ?? 0) + 1);
		}
	}
	for (const [key, n] of execOutCount) {
		if (n > 1) {
			errors.push({
				code: "E_MULTI_OUT",
				message: `exec pin ${key} has ${n} outgoing wires (max 1)`,
				nodeId: key.split(".")[0]!,
			});
		}
	}
	for (const [key, n] of valueInCount) {
		if (n > 1) {
			errors.push({
				code: "E_MULTI_IN",
				message: `input pin ${key} has ${n} incoming wires (max 1)`,
				nodeId: key.split(".")[0]!,
			});
		}
	}

	findValueCycle(prog, byId, errors);

	// Static div/mod zero after the edge pass (a raw wire into b clears it).
	for (const n of byId.values()) {
		if (n.type !== "value.div" && n.type !== "value.mod") continue;
		if (wiredB.has(n.id)) continue;
		const b = n.fields?.b;
		if (b === undefined || b === 0) {
			errors.push({
				code: "E_DIV_ZERO",
				message: `${n.type} divides by a static zero: wire input b to a non-zero divisor`,
				nodeId: n.id,
			});
		}
	}

	return sortIssues(errors);
}

/** Sort like compile.rs: by node id, then code; program-level errors trail. */
export function sortIssues(errors: Issue[]): Issue[] {
	return [...errors].sort((a, b) => {
		const an = a.nodeId ?? "";
		const bn = b.nodeId ?? "";
		if (an === "" && bn !== "") return 1;
		if (bn === "" && an !== "") return -1;
		if (an !== bn) return an < bn ? -1 : 1;
		return a.code < b.code ? -1 : a.code > b.code ? 1 : 0;
	});
}
