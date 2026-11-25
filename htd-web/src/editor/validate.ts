// Light client pre-checks — instant feedback while typing. The Rust
// reducer (`htd-spacetime/src/language/compile.rs`) is the validation
// authority: it owns accept/refuse, and every check here mirrors one of its
// refusal codes so the editor can highlight offenders before the round-trip.

import { MAX_NODES, MAX_PROGRAM_BYTES, PROGRAM_VERSION } from './types';
import type { Issue, ProgramJson, EdgeJson, NodeJson } from './types';
import { nodeType } from './registry';

function checkNode(id: string, n: NodeJson, errors: Issue[]): void {
  let def;
  try {
    def = nodeType(n.type);
  } catch {
    errors.push({ code: 'E_UNKNOWN_NODE', message: `unknown node type ${n.type}`, nodeId: id });
    return;
  }
  for (const f of def.fields ?? []) {
    const v = n.fields?.[f.key];
    if (v === undefined) continue;
    const bad =
      f.kind === 'enum'
        ? typeof v !== 'string' || !f.options?.includes(v)
        : f.kind === 'number'
          ? typeof v !== 'number' || !Number.isFinite(v)
          : typeof v !== 'boolean';
    if (bad) {
      errors.push({ code: 'E_FIELD', message: `field ${f.key} has the wrong type`, nodeId: id });
    }
  }
  for (const p of def.pins) {
    if (p.dir !== 'in' || !p.literal) continue;
    const v = n.fields?.[p.name];
    if (v === undefined) continue;
    const ok = p.kind === 'bool' ? typeof v === 'boolean' : typeof v === 'number' && Number.isFinite(v);
    if (!ok) {
      errors.push({ code: 'E_LITERAL', message: `input ${p.name} must be ${p.kind === 'bool' ? 'a boolean' : 'a finite number'}`, nodeId: id });
    }
  }
}

export function validate(p: unknown, raw?: string): Issue[] {
  const errors: Issue[] = [];
  if (!p || typeof p !== 'object') {
    return [{ code: 'E_MALFORMED', message: 'program must be valid JSON ({version:1, nodes[], edges[]})' }];
  }
  const prog = p as ProgramJson;
  if (prog.version !== PROGRAM_VERSION) {
    return [{ code: 'E_VERSION', message: `program version must be ${PROGRAM_VERSION}` }];
  }
  if (!Array.isArray(prog.nodes) || !Array.isArray(prog.edges)) {
    return [{ code: 'E_MALFORMED', message: 'program must be valid JSON ({version:1, nodes[], edges[]})' }];
  }
  if (prog.nodes.length > MAX_NODES) {
    errors.push({ code: 'E_TOO_LARGE', message: `program has ${prog.nodes.length} nodes (max ${MAX_NODES})` });
  }
  if (typeof raw === 'string' && raw.length > MAX_PROGRAM_BYTES) {
    errors.push({ code: 'E_TOO_LARGE', message: `program is ${raw.length} bytes (max ${MAX_PROGRAM_BYTES})` });
  }

  const byId = new Map<string, NodeJson>();
  let starts = 0;
  for (const n of prog.nodes) {
    if (!n || typeof n.id !== 'string' || typeof n.type !== 'string') {
      errors.push({ code: 'E_MALFORMED', message: 'node needs an id and a type' });
      continue;
    }
    if (byId.has(n.id)) {
      errors.push({ code: 'E_DUP_ID', message: `duplicate node id ${n.id}`, nodeId: n.id });
      continue;
    }
    byId.set(n.id, n);
    if (n.type === 'flow.start') starts++;
    checkNode(n.id, n, errors);
  }
  if (starts !== 1) {
    errors.push({ code: 'E_START_COUNT', message: `program needs exactly one start node (found ${starts})` });
  }

  const wiredB = new Set<string>(); // node ids with an edge into pin b
  const execOutCount = new Map<string, number>();
  const valueInCount = new Map<string, number>();
  for (const e of prog.edges as EdgeJson[]) {
    const from = byId.get(e.from?.node ?? '');
    const to = byId.get(e.to?.node ?? '');
    if (!from || !to) {
      errors.push({ code: 'E_BAD_PIN', message: `edge references missing node (${e.from?.node} -> ${e.to?.node})` });
      continue;
    }
    const fp = nodeType(from.type).pins.find((q) => q.name === e.from.pin);
    const tp = nodeType(to.type).pins.find((q) => q.name === e.to.pin);
    if (!fp || fp.dir !== 'out') {
      errors.push({ code: 'E_BAD_PIN', message: `bad source pin ${e.from.node}.${e.from.pin}`, nodeId: e.from.node });
      continue;
    }
    if (!tp || tp.dir !== 'in') {
      errors.push({ code: 'E_BAD_PIN', message: `bad target pin ${e.to.node}.${e.to.pin}`, nodeId: e.to.node });
      continue;
    }
    if (fp.kind !== tp.kind) {
      errors.push({ code: 'E_KIND_MISMATCH', message: `pin kind mismatch: ${fp.kind} -> ${tp.kind} (${e.from.node}.${e.from.pin} -> ${e.to.node}.${e.to.pin})`, nodeId: e.from.node });
      continue;
    }
    if (fp.kind === 'exec') {
      if (e.from.node === e.to.node) {
        errors.push({ code: 'E_SELF_LOOP', message: `exec self-loop on ${e.from.node}`, nodeId: e.from.node });
      }
      const key = `${e.from.node}.${e.from.pin}`;
      execOutCount.set(key, (execOutCount.get(key) ?? 0) + 1);
    } else {
      const key = `${e.to.node}.${e.to.pin}`;
      valueInCount.set(key, (valueInCount.get(key) ?? 0) + 1);
      if (e.to.pin === 'b') wiredB.add(e.to.node);
    }
  }
  for (const [key, n] of execOutCount) {
    if (n > 1) {
      errors.push({ code: 'E_MULTI_OUT', message: `exec pin ${key} has ${n} outgoing wires (max 1)`, nodeId: key.split('.')[0] });
    }
  }
  for (const [key, n] of valueInCount) {
    if (n > 1) {
      errors.push({ code: 'E_MULTI_IN', message: `input pin ${key} has ${n} incoming wires (max 1)`, nodeId: key.split('.')[0] });
    }
  }
  // Static div/mod zero after the edge pass (wire into b clears it).
  for (const n of byId.values()) {
    if (n.type !== 'value.div' && n.type !== 'value.mod') continue;
    if (wiredB.has(n.id)) continue;
    const b = n.fields?.b;
    if (b === undefined || b === 0) {
      errors.push({ code: 'E_DIV_ZERO', message: `${n.type} divides by a static zero: wire input b to a non-zero divisor`, nodeId: n.id });
    }
  }

  return sortIssues(errors);
}

/** Sort like compile.rs: by node id, then code; program-level errors trail. */
export function sortIssues(errors: Issue[]): Issue[] {
  return [...errors].sort((a, b) => {
    const an = a.nodeId ?? '';
    const bn = b.nodeId ?? '';
    if (an === '' && bn !== '') return 1;
    if (bn === '' && an !== '') return -1;
    if (an !== bn) return an < bn ? -1 : 1;
    return a.code < b.code ? -1 : a.code > b.code ? 1 : 0;
  });
}
