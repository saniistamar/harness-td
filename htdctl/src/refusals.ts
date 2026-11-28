// Refusal text is the module's: `CODE: text` joined by `; ` (the compiler's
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
