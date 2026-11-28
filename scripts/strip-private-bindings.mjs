// Post-regen patch: TS codegen always emits every row *type* in the module
// schema, including the rows of private tables — the 006 private tables
// (rng_secrets, decide_requests, system_auth) would otherwise surface their
// `RngSecret`/`DecideRequest`/`SystemAuth` schemas in types.ts. Nothing
// generated references them (private tables are accessors-only), so the
// blocks are stripped after every `spacetime generate`. The module-side
// freeze test (htd-spacetime sim_tests::module_bindings_never_see_the_private_tables)
// scans htd-web/src/module_bindings/ for exactly these needles.
//
// Usage: node scripts/strip-private-bindings.mjs <bindings-dir> [<more-dirs>...]
// Idempotent; exits non-zero if a needle survives in the tree.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const NEEDLES = [
	"RngSecret",
	"DecideRequest",
	"SystemAuth",
	"WavePlan",
	"SessionSecret",
	"rng_secrets",
	"decide_requests",
	"system_auth",
	"wave_plans",
	"session_secrets",
];

// Matches the paired `export const X = __t.object(...)` / `export type X = ...`
// block, plus any leading comment lines directly above it.
function stripTypes(text, names) {
	const alt = names.join("|");
	const re = new RegExp(
		`(?:\n(?://[^\n]*\n)?)*export const (?:${alt}) = __t\\.object\\((?:.|\\n)*?\\}\\);\\nexport type (?:${alt}) = __Infer<typeof (?:${alt})>;\\n?`,
		"g",
	);
	return text.replace(re, "");
}

function walk(dir) {
	const out = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const p = join(dir, entry.name);
		if (entry.isDirectory()) out.push(...walk(p));
		else if (p.endsWith(".ts")) out.push(p);
	}
	return out;
}

const roots = process.argv.slice(2);
if (roots.length === 0) {
	console.error("usage: node strip-private-bindings.mjs <bindings-dir>...");
	process.exit(2);
}

const offenders = [];
for (const root of roots) {
	for (const file of walk(root)) {
		const before = readFileSync(file, "utf8");
		const after = stripTypes(before, [
			"RngSecret",
			"DecideRequest",
			"SystemAuth",
			"WavePlan",
			"SessionSecret",
		]);
		if (after !== before) {
			writeFileSync(file, after);
			console.log(`stripped private types from ${file}`);
		}
		for (const needle of NEEDLES) {
			if (after.includes(needle)) offenders.push(`${file} mentions ${needle}`);
		}
	}
}

if (offenders.length > 0) {
	console.error(offenders.join("\n"));
	process.exit(1);
}
console.log("clean");
