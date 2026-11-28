// Refusal text is the sim's: `CODE: text` joined by `; ` (the compiler's
// Display and the reducers' Err(String)). The parse is the web's, ported
// (024 D11): known codes pin the vocabulary; unknown text renders raw.

export interface Refusal {
	readonly code: string;
	readonly text: string;
	readonly node?: string;
	/** true = shaped `CODE: …` validation refusal; false = naked text. */
	readonly validation: boolean;
}

const REFUSAL_RE = /^(E_[A-Z0-9_]+):\s*(.*?)(?:\s+\(node\s+([^\s)]+)\))?$/;

export function parseRefusals(raw: string): Array<Refusal> {
	const out: Array<Refusal> = [];
	for (const part of raw.split("; ")) {
		const trimmed = part.trim();
		if (trimmed.length === 0) continue;
		const m = REFUSAL_RE.exec(trimmed);
		if (m === null || m[1] === undefined || m[2] === undefined) {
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

/** The first structured code, or the raw text when none is shaped. */
export function refusalCode(raw: string): string {
	const first = parseRefusals(raw)[0];
	if (first === undefined) return "E_UNKNOWN";
	return first.validation ? first.code : "E_REFUSED";
}

/** The sim's full E_* vocabulary (027: 43 codes), pinned against the
 *  Rust-emitted snapshot by tests — a code the sim gains or loses is a
 *  red test here, not a silent drift in the copy. */
export const KNOWN_CODES: ReadonlyArray<string> = [
	"E_MALFORMED",
	"E_VERSION",
	"E_TOO_LARGE",
	"E_DUP_ID",
	"E_UNKNOWN_NODE",
	"E_START_COUNT",
	"E_FIELD",
	"E_LITERAL",
	"E_BAD_PIN",
	"E_KIND_MISMATCH",
	"E_MULTI_OUT",
	"E_MULTI_IN",
	"E_SELF_LOOP",
	"E_CYCLE",
	"E_DIV_ZERO",
	"E_EVAL_BUDGET",
	"E_NO_TOWER",
	"E_NO_WORLD",
	"E_TOWER_CAP",
	"E_CORE",
	"E_POOR",
	// 019 P4.5 — the energy pool (the load path's allocation refusal).
	"E_ENERGY",
	// 019 P3 — the purchase path. 027 R29: the two cap ladders only
	// (E_OWNED/E_LOCKED retired with the one-off raises).
	"E_NO_TECH",
	"E_NOT_LADDER",
	"E_MAXED",
	// 006 P4a — the decide grammar, appended in rule order.
	"E_DECIDE_OPTIONS",
	"E_DECIDE_INSTRUCTIONS",
	"E_DECIDE_SCALE",
	// 006 P4c — the oracle queue's system surface.
	"E_NO_CLAIM",
	"E_BAD_TOKEN",
	"E_NO_REQUEST",
	"E_ANSWERED",
	"E_BAD_SOURCE",
	// 006 P4 fix — R5's operator-material shape refusal.
	"E_BAD_MATERIAL",
	// 027 P1 — the session: the credential and the phase gates
	// (D3/D4/D5, R8, R11, R32).
	"E_CODE",
	"E_NO_PLAYER",
	"E_STARTED",
	"E_ROSTER_FULL",
	"E_DUP_NAME",
	"E_RUNNING",
	"E_EMPTY_ROSTER",
	"E_PREGAME",
	// 027 R20 — the per-tick post budget (the feed's post path).
	"E_POST_BUDGET",
];
