// The refusal surface (W4, P6.4): service refusal strings are
// `CODE: text (node id)` joined by `; ` (htd-spacetime's CompileError
// Display + reducer Err(String)). The parser distinguishes shaped
// `CODE: …` validation refusals from transport failures — validation
// renders with its badge, transport rides raw, nothing is re-badged as
// E_MALFORMED. The vocabulary pins against the Rust-emitted
// rust_snapshot.json (W6) by tests; codes unknown to the snapshot still
// render (raw), KNOWN_CODES only pins what the tests name.

import type { Issue } from "../editor/types";

const REFUSAL_RE = /^(E_[A-Z0-9_]+):\s*(.*?)(?:\s+\(node\s+([^\s)]+)\))?$/;

export interface Refusal {
	code: string;
	text: string;
	node?: string | undefined;
	/** true = shaped `CODE: …` validation refusal; false = transport/naked
	 *  text. */
	validation: boolean;
}

export function parseRefusals(raw: string): Array<Refusal> {
	const out: Array<Refusal> = [];
	for (const part of raw.split("; ")) {
		const trimmed = part.trim();
		if (trimmed.length === 0) continue;
		const m = REFUSAL_RE.exec(trimmed);
		if (m === null || m[1] === undefined || m[2] === undefined) {
			// Not in the canonical shape: a transport failure or naked text —
			// keep it verbatim, never re-badge it.
			out.push({ code: "", text: trimmed, validation: false });
			continue;
		}
		out.push({
			code: m[1],
			text: m[2],
			...(m[3] !== undefined ? { node: m[3] } : {}),
			validation: true,
		});
	}
	return out;
}

export function refusalToIssue(r: Refusal): Issue {
	// exactOptionalPropertyTypes: the node id joins the issue only when
	// the refusal carried one.
	return {
		code: r.code,
		message: r.text,
		...(r.node !== undefined ? { nodeId: r.node } : {}),
	};
}

/** The full E_* vocabulary shipped by the sim — pinned against the
 * Rust-emitted rust_snapshot.json (W6) by tests; codes unknown to the
 * snapshot still render (raw), this list only pins what the tests name. */
export const KNOWN_CODES: Record<string, true> = {
	E_MALFORMED: true,
	E_VERSION: true,
	E_TOO_LARGE: true,
	E_DUP_ID: true,
	E_UNKNOWN_NODE: true,
	E_START_COUNT: true,
	E_FIELD: true,
	E_LITERAL: true,
	E_BAD_PIN: true,
	E_KIND_MISMATCH: true,
	E_MULTI_OUT: true,
	E_MULTI_IN: true,
	E_SELF_LOOP: true,
	E_CYCLE: true,
	E_DIV_ZERO: true,
	E_EVAL_BUDGET: true,
	E_NO_TOWER: true,
	E_NO_WORLD: true,
	E_TOWER_CAP: true,
	E_CORE: true,
	E_POOR: true,
	// 019 P4.5 — the global energy pool (the load path's allocation refusal).
	E_ENERGY: true,
	// 019 P3 — the tech purchase path. 027 R29: purchases are the two cap
	// ladders only — the one-off raises and unlock-effect nodes deleted
	// from the tree (E_OWNED/E_LOCKED retired with them).
	E_NO_TECH: true,
	E_NOT_LADDER: true,
	E_MAXED: true,
	// 006 — the decide grammar and the oracle queue's system surface.
	E_DECIDE_OPTIONS: true,
	E_DECIDE_INSTRUCTIONS: true,
	E_DECIDE_SCALE: true,
	E_NO_CLAIM: true,
	E_BAD_TOKEN: true,
	E_NO_REQUEST: true,
	E_ANSWERED: true,
	E_BAD_SOURCE: true,
	E_BAD_MATERIAL: true,
	// 027 P1 — the session: the credential and the phase gates
	// (D3/D4/D5, R8, R11, R32).
	E_CODE: true,
	E_NO_PLAYER: true,
	E_STARTED: true,
	E_ROSTER_FULL: true,
	E_DUP_NAME: true,
	E_RUNNING: true,
	E_EMPTY_ROSTER: true,
	E_PREGAME: true,
	// 027 R20 — the per-tick post budget (the feed's post path).
	E_POST_BUDGET: true,
};

/** One display line per refusal: badge code + service text (+ node id when
 *  present). Transport failures have no badge — raw text only. */
export function formatRefusal(refusal: Refusal): string {
	if (!refusal.validation) return refusal.text;
	return refusal.node !== undefined
		? `${refusal.code}: ${refusal.text} · ${refusal.node}`
		: `${refusal.code}: ${refusal.text}`;
}
