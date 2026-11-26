import type {
	CompiledProgram,
	EdgeJson,
	NodeJson,
	ProgramJson,
	TurretHost,
	WorldReader,
} from "../src/engine";
import { compileProgram } from "../src/engine";

export function prog(nodes: NodeJson[], edges: EdgeJson[] = []): ProgramJson {
	return { version: 1, nodes, edges };
}

export function n(
	id: string,
	type: string,
	fields?: Record<string, number | string | boolean>,
): NodeJson {
	return { id, type, x: 0, y: 0, ...(fields ? { fields } : {}) };
}

export function e(
	fromNode: string,
	fromPin: string,
	toNode: string,
	toPin: string,
): EdgeJson {
	return {
		from: { node: fromNode, pin: fromPin },
		to: { node: toNode, pin: toPin },
	};
}

export function compileOk(p: ProgramJson): CompiledProgram {
	const r = compileProgram(p);
	if (!r.ok)
		throw new Error(
			`compile failed: ${r.errors.map((x) => x.message).join("; ")}`,
		);
	return r.program;
}

export function reader(over: Partial<WorldReader> = {}): WorldReader {
	let t = 0;
	const base: WorldReader = {
		heading: () => 0,
		bearing: () => 0,
		leadBearing: () => 0,
		distance: () => Infinity,
		count: () => 0,
		tick: () => t++,
		random: () => 0,
	};
	return { ...base, ...over } as WorldReader;
}

export function recorder(): TurretHost & {
	fired: Array<{ projectile: string; heading: number }>;
} {
	const fired: Array<{ projectile: string; heading: number }> = [];
	return {
		fired,
		spawn: (projectile, heading) => {
			fired.push({ projectile, heading });
		},
	};
}
