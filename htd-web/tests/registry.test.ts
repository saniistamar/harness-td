import { describe, expect, it } from 'vitest';
import { NODE_TYPES, nodeType, literalDefault, START, MOVE, TARGET } from '../src/editor/registry';

// The Rust catalogue (htd-spacetime/src/language/registry.rs) is the
// authority. This pin list drifts loud when the module gains or loses a node.
const RUST_KEYS = [
  'flow.start',
  'flow.rotate',
  'flow.fire',
  'flow.wait',
  'flow.if',
  'flow.move',
  'flow.init',
  'flow.target',
  'value.constant',
  'value.heading',
  'value.bearing',
  'value.lead',
  'value.distance',
  'value.count',
  'value.tick',
  'value.resource',
  'value.random',
  'value.add',
  'value.sub',
  'value.mul',
  'value.div',
  'value.mod',
  'value.lt',
  'value.gt',
  'value.eq',
  'value.and',
  'value.or',
  'value.not',
];

describe('registry mirror', () => {
  it('covers exactly the Rust catalogue key set', () => {
    expect(NODE_TYPES.map((t) => t.key).sort()).toEqual([...RUST_KEYS].sort());
  });

  it('throws on unknown keys', () => {
    expect(() => nodeType('value.pow')).toThrow(/unknown node type/);
  });

  it('marks literal inputs literally and exec pins not', () => {
    const rotate = nodeType('flow.rotate');
    const deg = rotate.pins.find((p) => p.name === 'deg')!;
    expect(deg.literal).toBe(true);
    expect(deg.kind).toBe('number');
    const execIn = rotate.pins.find((p) => p.name === 'in')!;
    expect(execIn.literal).toBeUndefined();
    expect(execIn.kind).toBe('exec');
  });

  it('keeps enum options in sync with the module vocabulary', () => {
    expect(nodeType('flow.fire').fields![0].options).toEqual(['bolt', 'shell', 'beam']);
    expect(nodeType(TARGET).fields![0].options).toEqual(['nearest', 'strongest', 'advanced']);
    expect(nodeType('value.lead').fields![0].options).toEqual(['bolt', 'shell', 'beam']);
  });

  it('groups nodes flow/value', () => {
    expect(nodeType(START).group).toBe('flow');
    expect(nodeType(MOVE).group).toBe('flow');
    expect(nodeType('value.add').group).toBe('value');
  });

  it('defaults literals like the server fallbacks', () => {
    expect(literalDefault('flow.wait', 't')).toBe(1);
    expect(literalDefault('value.random', 'max')).toBe(100);
    expect(literalDefault('value.add', 'a')).toBe(0);
    expect(literalDefault('flow.if', 'cond')).toBe(false);
  });
});
