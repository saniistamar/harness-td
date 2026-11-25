import type { CompiledNode, CompiledProgram, FieldValue, WorldReader } from './types';

type Value = number | boolean;

/**
 * Evaluate a value node. Pure: reads only the WorldReader and the graph.
 * Unwired input pins read their literal (when the pin allows one) or 0/false.
 * `seen` guards against cycles that slipped past validation.
 */
export function evalNode(
  prog: CompiledProgram,
  nodeId: string,
  world: WorldReader,
  seen: Set<string> = new Set(),
): Value {
  if (seen.has(nodeId)) throw new Error(`value cycle at ${nodeId}`);
  const node = prog.nodes.get(nodeId);
  if (!node) throw new Error(`missing value node ${nodeId}`);
  seen.add(nodeId);
  const out = evalByType(node, prog, world, seen);
  seen.delete(nodeId);
  return out;
}

function asNumber(v: FieldValue | undefined): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return 0;
}

function asBool(v: FieldValue | undefined): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number' && Number.isFinite(v)) return v !== 0;
  return false;
}

function input(node: CompiledNode, pin: string, prog: CompiledProgram, world: WorldReader, seen: Set<string>): number {
  const b = node.inputs[pin];
  return asNumber(b?.wire ? evalNode(prog, b.wire.node, world, seen) : b?.literal);
}

function boolInput(node: CompiledNode, pin: string, prog: CompiledProgram, world: WorldReader, seen: Set<string>): boolean {
  const b = node.inputs[pin];
  return asBool(b?.wire ? evalNode(prog, b.wire.node, world, seen) : b?.literal);
}

function fieldNum(node: CompiledNode, key: string): number {
  const v = node.json.fields?.[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function evalByType(node: CompiledNode, prog: CompiledProgram, world: WorldReader, seen: Set<string>): Value {
  const n = (pin: string) => input(node, pin, prog, world, seen);
  const b = (pin: string) => boolInput(node, pin, prog, world, seen);
  switch (node.def.key) {
    case 'value.constant':
      return fieldNum(node, 'value');
    case 'value.heading':
      return world.heading();
    case 'value.bearing':
      return world.bearing();
    case 'value.lead':
      return world.leadBearing(String(node.json.fields?.['projectile'] ?? 'shell'));
    case 'value.distance':
      return world.distance();
    case 'value.count':
      return world.count();
    case 'value.tick':
      return world.tick();
    case 'value.random':
      return world.random(n('min'), n('max'));
    case 'value.add':
      return n('a') + n('b');
    case 'value.sub':
      return n('a') - n('b');
    case 'value.mul':
      return n('a') * n('b');
    case 'value.div': {
      const d = n('b');
      return d === 0 ? 0 : n('a') / d;
    }
    case 'value.mod': {
      const d = n('b');
      return d === 0 ? 0 : n('a') % d;
    }
    case 'value.lt':
      return n('a') < n('b');
    case 'value.gt':
      return n('a') > n('b');
    case 'value.eq':
      return n('a') === n('b');
    case 'value.and':
      return b('a') && b('b');
    case 'value.or':
      return b('a') || b('b');
    case 'value.not':
      return !b('a');
    default:
      throw new Error(`not a value node: ${node.def.key}`);
  }
}
