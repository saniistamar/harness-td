// The refusal surface: server refusal strings are `CODE: text (node id)`
// joined by `; ` (htd-spacetime's CompileError Display + reducer Err(String)).
// W4: the parser distinguishes VALIDATION refusals (shaped `CODE: ...`) from
// TRANSPORT failures (anything else) — validation renders in the error
// surface, transport surfaces on the connection chip. Unknown shapes render
// raw; nothing is re-badged as E_MALFORMED.

import type { Issue } from "../editor/types";

const REFUSAL_RE = /^(E_[A-Z0-9_]+):\s*(.*?)(?:\s+\(node\s+([^\s)]+)\))?$/;

export interface Refusal {
	code: string;
	text: string;
	node?: string;
	/** true = shaped `CODE: …` validation refusal; false = transport/naked text. */
	validation: boolean;
}

export function parseRefusals(raw: string): Refusal[] {
	const out: Refusal[] = [];
	for (const part of raw.split("; ")) {
		const trimmed = part.trim();
		if (!trimmed) continue;
		const m = REFUSAL_RE.exec(trimmed);
		if (!m) {
			// Not in the canonical shape: a transport failure or naked text —
			// keep it verbatim, never re-badge it.
			out.push({ code: "", text: trimmed, validation: false });
			continue;
		}
		out.push({ code: m[1], text: m[2], node: m[3], validation: true });
	}
	return out;
}

export function refusalToIssue(r: Refusal): Issue {
	return { code: r.code, message: r.text, nodeId: r.node };
}

/** The full E_* vocabulary shipped by the module — pinned against the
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
	E_NO_MODULE: true,
	E_NO_WORLD: true,
	E_MODULE_CAP: true,
	E_TOWER: true,
	E_POOR: true,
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
};

/** One display line per refusal: badge code + server text (+ node id when
 * present). Transport failures have no badge — raw text only. */
export function formatRefusal(r: Refusal): string {
	if (!r.validation) return r.text;
	return r.node ? `${r.code}: ${r.text} · ${r.node}` : `${r.code}: ${r.text}`;
}
