// The refusal surface carried into the next tree (W4, P6.4). The old
// `src/net/refusals.ts` is the reference and stays untouched (008 D18) —
// but it is written against the base TypeScript flags, and the strict
// flags of tsconfig.next (008 D12) fail on it, so the boundary lives here
// until the cutover. Server refusal strings are `CODE: text (node id)`
// joined by `; `; the parser distinguishes shaped `CODE: …` validation
// refusals from transport failures — validation renders with its badge,
// transport rides raw, nothing is re-badged as E_MALFORMED.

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

/** One display line per refusal: badge code + server text (+ node id when
 *  present). Transport failures have no badge — raw text only. */
export function formatRefusal(refusal: Refusal): string {
	if (!refusal.validation) return refusal.text;
	return refusal.node !== undefined
		? `${refusal.code}: ${refusal.text} · ${refusal.node}`
		: `${refusal.code}: ${refusal.text}`;
}
