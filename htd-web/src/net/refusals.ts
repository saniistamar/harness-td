// The refusal surface: server refusal strings are `CODE: text (node id)`
// joined by `; ` (htd-spacetime's CompileError Display + reducer Err(String)).
// Parse the code, render the text; unknown codes still render raw.

import type { Issue } from '../editor/types';

const REFUSAL_RE = /^(E_[A-Z0-9_]+):\s*(.*?)(?:\s+\(node\s+([^\s)]+)\))?$/;

export interface Refusal {
  code: string;
  text: string;
  node?: string;
}

export function parseRefusals(raw: string): Refusal[] {
  const out: Refusal[] = [];
  for (const part of raw.split('; ')) {
    const m = REFUSAL_RE.exec(part.trim());
    if (!m) {
      // Not in the canonical shape (transport errors, naked text): keep it visible.
      if (part.trim()) out.push({ code: 'E_MALFORMED', text: part.trim() });
      continue;
    }
    out.push({ code: m[1], text: m[2], node: m[3] });
  }
  return out;
}

export function refusalToIssue(r: Refusal): Issue {
  return { code: r.code, message: r.text, nodeId: r.node };
}

/** The full E_* vocabulary shipped by the module (compile.rs, reducers.rs,
 * interpret.rs). Codes unknown to this table still render — this map only
 * pins the ones the docs/tests name, so a renamed code is loud here. */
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
};

/** One display line per refusal: badge code + server text (+ node id when present). */
export function formatRefusal(r: Refusal): string {
  return r.node ? `${r.code}: ${r.text} · ${r.node}` : `${r.code}: ${r.text}`;
}
