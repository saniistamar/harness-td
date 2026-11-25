import { nodeType } from './registry';
import type {
  CompileError,
  CompiledNode,
  CompiledProgram,
  FieldValue,
  InputBinding,
  NodeType,
  NodeJson,
  ProgramJson,
} from './types';

const LITERAL_FALLBACK: Record<string, FieldValue> = {
  number: 0,
  bool: false,
};

function fieldError(node: NodeJson, def: NodeType): string | null {
  if (!node.fields) return null;
  for (const fdef of def.fields ?? []) {
    const v = node.fields[fdef.key];
    if (v === undefined) continue;
    if (fdef.kind === 'enum') {
      if (typeof v !== 'string' || !fdef.options!.includes(v)) {
        return `field ${fdef.key} must be one of ${fdef.options!.join(', ')}`;
      }
    } else if (fdef.kind === 'number') {
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        return `field ${fdef.key} must be a finite number`;
      }
    } else if (typeof v !== 'boolean') {
      return `field ${fdef.key} must be a boolean`;
    }
  }
  return null;
}

/** Validate and compile a program. Rejects anything that would run unsafely. */
export function compileProgram(
  p: ProgramJson,
): { ok: true; program: CompiledProgram } | { ok: false; errors: CompileError[] } {
  const errors: CompileError[] = [];
  const err = (message: string, nodeId?: string) => errors.push({ message, nodeId });

  if (!p || p.version !== 1 || !Array.isArray(p.nodes) || !Array.isArray(p.edges)) {
    return { ok: false, errors: [{ message: 'program must be {version:1, nodes[], edges[]}' }] };
  }

  const byId = new Map<string, NodeJson>();
  let startCount = 0;
  for (const n of p.nodes) {
    if (byId.has(n.id)) {
      err(`duplicate node id ${n.id}`, n.id);
      continue;
    }
    byId.set(n.id, n);
    let def: NodeType;
    try {
      def = nodeType(n.type);
    } catch {
      err(`unknown node type ${n.type}`, n.id);
      continue;
    }
    if (def.key === 'flow.start') startCount++;
    const fe = fieldError(n, def);
    if (fe) err(fe, n.id);
    for (const pdef of def.pins) {
      if (pdef.dir !== 'in' || !pdef.literal) continue;
      const v = n.fields?.[pdef.name];
      if (v === undefined) continue;
      const want = pdef.kind === 'bool' ? 'boolean' : 'number';
      if (typeof v !== want) err(`input ${pdef.name} must be ${want}`, n.id);
    }
  }
  if (startCount !== 1) err(`program needs exactly one start node (found ${startCount})`);

  const defs = new Map<string, NodeType>();
  for (const [id, n] of byId) {
    try {
      defs.set(id, nodeType(n.type));
    } catch {
      /* already reported */
    }
  }

  const pin = (nodeId: string, pinName: string) => {
    const def = defs.get(nodeId);
    return def?.pins.find((q) => q.name === pinName) ?? null;
  };

  const execOutCount = new Map<string, number>(); // "node.pin" -> count
  const valueInCount = new Map<string, number>();
  const valueEdges: Array<[string, string]> = []; // fromNode -> toNode (value graph)

  for (const e of p.edges) {
    const f = byId.has(e.from.node);
    const t = byId.has(e.to.node);
    if (!f || !t) {
      err(`edge references missing node (${e.from.node ?? '?'} → ${e.to.node ?? '?'})`);
      continue;
    }
    const fp = pin(e.from.node, e.from.pin);
    const tp = pin(e.to.node, e.to.pin);
    if (!fp || fp.dir !== 'out') err(`bad source pin ${e.from.node}.${e.from.pin}`, e.from.node);
    if (!tp || tp.dir !== 'in') err(`bad target pin ${e.to.node}.${e.to.pin}`, e.to.node);
    if (!fp || !tp || fp.dir !== 'out' || tp.dir !== 'in') continue;
    if (fp.kind !== tp.kind) {
      err(`pin kind mismatch: ${fp.kind} → ${tp.kind} (${e.from.node}.${e.from.pin} → ${e.to.node}.${e.to.pin})`);
      continue;
    }
    if (fp.kind === 'exec') {
      if (e.from.node === e.to.node) err(`exec self-loop on ${e.from.node}`, e.from.node);
      const key = `${e.from.node}.${e.from.pin}`;
      execOutCount.set(key, (execOutCount.get(key) ?? 0) + 1);
    } else {
      const key = `${e.to.node}.${e.to.pin}`;
      valueInCount.set(key, (valueInCount.get(key) ?? 0) + 1);
      valueEdges.push([e.from.node, e.to.node]);
    }
  }
  for (const [key, n] of execOutCount) {
    if (n > 1) err(`exec pin ${key} has ${n} outgoing wires (max 1)`, key.split('.')[0]);
  }
  for (const [key, n] of valueInCount) {
    if (n > 1) err(`input pin ${key} has ${n} incoming wires (max 1)`, key.split('.')[0]);
  }

  // Cycle rejection over the value subgraph.
  const valueAdj = new Map<string, string[]>();
  for (const [from, to] of valueEdges) {
    if (!valueAdj.has(from)) valueAdj.set(from, []);
    valueAdj.get(from)!.push(to);
  }
  const state = new Map<string, 0 | 1 | 2>(); // 0 unvisited, 1 in-stack, 2 done
  const dfs = (id: string): boolean => {
    state.set(id, 1);
    for (const next of valueAdj.get(id) ?? []) {
      const s = state.get(next) ?? 0;
      if (s === 1 || (s === 0 && dfs(next))) return true;
    }
    state.set(id, 2);
    return false;
  };
  for (const id of defs.keys()) {
    if ((state.get(id) ?? 0) === 0 && dfs(id)) {
      err(`value graph has a cycle through ${id}`, id);
      break;
    }
  }

  if (errors.length) return { ok: false, errors };

  // Build compiled form.
  const nodes = new Map<string, CompiledNode>();
  let startId = '';
  for (const n of p.nodes) {
    const def = defs.get(n.id)!;
    const inputs: Record<string, InputBinding> = {};
    for (const pdef of def.pins) {
      if (pdef.dir !== 'in') continue;
      inputs[pdef.name] = {};
      if (pdef.literal) {
        inputs[pdef.name].literal = n.fields?.[pdef.name] ?? LITERAL_FALLBACK[pdef.kind];
      }
    }
    const execOut: Record<string, string | null> = {};
    for (const pdef of def.pins) {
      if (pdef.dir === 'out' && pdef.kind === 'exec') execOut[pdef.name] = null;
    }
    const compiled: CompiledNode = { id: n.id, def, json: n, inputs, execOut };
    nodes.set(n.id, compiled);
    if (def.key === 'flow.start') startId = n.id;
  }
  for (const e of p.edges) {
    const fp = pin(e.from.node, e.from.pin);
    const tp = pin(e.to.node, e.to.pin);
    if (!fp || !tp || fp.kind !== tp.kind) continue;
    const from = nodes.get(e.from.node)!;
    const to = nodes.get(e.to.node)!;
    if (fp.kind === 'exec') {
      from.execOut[fp.name] = to.id;
    } else {
      to.inputs[tp.name].wire = { node: from.id, pin: fp.name };
    }
  }

  return { ok: true, program: { nodes, startId } };
}
