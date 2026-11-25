import type { NodeType } from './types';

// The node catalogue. Flow nodes execute; value nodes are pure functions.
// Tick costs live here as data — retuning is a table edit, not a code change.

export const NODE_TYPES: NodeType[] = [
  // ---- flow ----
  {
    key: 'flow.start',
    group: 'flow',
    label: 'start',
    ticks: 0,
    pins: [{ name: 'next', label: '', kind: 'exec', dir: 'out' }],
  },
  {
    key: 'flow.rotate',
    group: 'flow',
    label: 'rotate',
    ticks: 6,
    pins: [
      { name: 'in', label: '', kind: 'exec', dir: 'in' },
      { name: 'deg', label: 'deg', kind: 'number', dir: 'in', literal: true },
      { name: 'next', label: '', kind: 'exec', dir: 'out' },
    ],
  },
  {
    key: 'flow.fire',
    group: 'flow',
    label: 'fire',
    ticks: 4,
    pins: [
      { name: 'in', label: '', kind: 'exec', dir: 'in' },
      { name: 'next', label: '', kind: 'exec', dir: 'out' },
    ],
    fields: [
      {
        key: 'projectile',
        label: 'type',
        kind: 'enum',
        options: ['bolt', 'shell', 'beam'],
        default: 'bolt',
      },
    ],
  },
  {
    key: 'flow.wait',
    group: 'flow',
    label: 'wait',
    pins: [
      { name: 'in', label: '', kind: 'exec', dir: 'in' },
      { name: 't', label: 't', kind: 'number', dir: 'in', literal: true },
      { name: 'next', label: '', kind: 'exec', dir: 'out' },
    ],
  },
  {
    key: 'flow.if',
    group: 'flow',
    label: 'if',
    ticks: 1,
    pins: [
      { name: 'in', label: '', kind: 'exec', dir: 'in' },
      { name: 'cond', label: 'cond', kind: 'bool', dir: 'in', literal: true },
      { name: 'true', label: 'true', kind: 'exec', dir: 'out' },
      { name: 'false', label: 'false', kind: 'exec', dir: 'out' },
    ],
  },
  // ---- value ----
  {
    key: 'value.constant',
    group: 'value',
    label: 'constant',
    pins: [{ name: 'out', label: '', kind: 'number', dir: 'out' }],
    fields: [{ key: 'value', label: 'value', kind: 'number', default: 0 }],
  },
  {
    key: 'value.heading',
    group: 'value',
    label: 'turret heading',
    pins: [{ name: 'out', label: '', kind: 'number', dir: 'out' }],
  },
  {
    key: 'value.bearing',
    group: 'value',
    label: 'enemy bearing',
    pins: [{ name: 'out', label: '', kind: 'number', dir: 'out' }],
  },
  {
    key: 'value.lead',
    group: 'value',
    label: 'enemy lead',
    pins: [{ name: 'out', label: '', kind: 'number', dir: 'out' }],
    fields: [
      {
        key: 'projectile',
        label: 'type',
        kind: 'enum',
        options: ['bolt', 'shell', 'beam'],
        default: 'shell',
      },
    ],
  },
  {
    key: 'value.distance',
    group: 'value',
    label: 'enemy distance',
    pins: [{ name: 'out', label: '', kind: 'number', dir: 'out' }],
  },
  {
    key: 'value.count',
    group: 'value',
    label: 'enemy count',
    pins: [{ name: 'out', label: '', kind: 'number', dir: 'out' }],
  },
  {
    key: 'value.tick',
    group: 'value',
    label: 'sim tick',
    pins: [{ name: 'out', label: '', kind: 'number', dir: 'out' }],
  },
  {
    key: 'value.random',
    group: 'value',
    label: 'random',
    pins: [
      { name: 'min', label: 'min', kind: 'number', dir: 'in', literal: true },
      { name: 'max', label: 'max', kind: 'number', dir: 'in', literal: true },
      { name: 'out', label: '', kind: 'number', dir: 'out' },
    ],
  },
  {
    key: 'value.add',
    group: 'value',
    label: 'a + b',
    pins: [
      { name: 'a', label: 'a', kind: 'number', dir: 'in', literal: true },
      { name: 'b', label: 'b', kind: 'number', dir: 'in', literal: true },
      { name: 'out', label: '', kind: 'number', dir: 'out' },
    ],
  },
  {
    key: 'value.sub',
    group: 'value',
    label: 'a − b',
    pins: [
      { name: 'a', label: 'a', kind: 'number', dir: 'in', literal: true },
      { name: 'b', label: 'b', kind: 'number', dir: 'in', literal: true },
      { name: 'out', label: '', kind: 'number', dir: 'out' },
    ],
  },
  {
    key: 'value.mul',
    group: 'value',
    label: 'a × b',
    pins: [
      { name: 'a', label: 'a', kind: 'number', dir: 'in', literal: true },
      { name: 'b', label: 'b', kind: 'number', dir: 'in', literal: true },
      { name: 'out', label: '', kind: 'number', dir: 'out' },
    ],
  },
  {
    key: 'value.div',
    group: 'value',
    label: 'a ÷ b',
    pins: [
      { name: 'a', label: 'a', kind: 'number', dir: 'in', literal: true },
      { name: 'b', label: 'b', kind: 'number', dir: 'in', literal: true },
      { name: 'out', label: '', kind: 'number', dir: 'out' },
    ],
  },
  {
    key: 'value.mod',
    group: 'value',
    label: 'a mod b',
    pins: [
      { name: 'a', label: 'a', kind: 'number', dir: 'in', literal: true },
      { name: 'b', label: 'b', kind: 'number', dir: 'in', literal: true },
      { name: 'out', label: '', kind: 'number', dir: 'out' },
    ],
  },
  {
    key: 'value.lt',
    group: 'value',
    label: 'a < b',
    pins: [
      { name: 'a', label: 'a', kind: 'number', dir: 'in', literal: true },
      { name: 'b', label: 'b', kind: 'number', dir: 'in', literal: true },
      { name: 'out', label: '', kind: 'bool', dir: 'out' },
    ],
  },
  {
    key: 'value.gt',
    group: 'value',
    label: 'a > b',
    pins: [
      { name: 'a', label: 'a', kind: 'number', dir: 'in', literal: true },
      { name: 'b', label: 'b', kind: 'number', dir: 'in', literal: true },
      { name: 'out', label: '', kind: 'bool', dir: 'out' },
    ],
  },
  {
    key: 'value.eq',
    group: 'value',
    label: 'a = b',
    pins: [
      { name: 'a', label: 'a', kind: 'number', dir: 'in', literal: true },
      { name: 'b', label: 'b', kind: 'number', dir: 'in', literal: true },
      { name: 'out', label: '', kind: 'bool', dir: 'out' },
    ],
  },
  {
    key: 'value.and',
    group: 'value',
    label: 'a and b',
    pins: [
      { name: 'a', label: 'a', kind: 'bool', dir: 'in', literal: true },
      { name: 'b', label: 'b', kind: 'bool', dir: 'in', literal: true },
      { name: 'out', label: '', kind: 'bool', dir: 'out' },
    ],
  },
  {
    key: 'value.or',
    group: 'value',
    label: 'a or b',
    pins: [
      { name: 'a', label: 'a', kind: 'bool', dir: 'in', literal: true },
      { name: 'b', label: 'b', kind: 'bool', dir: 'in', literal: true },
      { name: 'out', label: '', kind: 'bool', dir: 'out' },
    ],
  },
  {
    key: 'value.not',
    group: 'value',
    label: 'not a',
    pins: [
      { name: 'a', label: 'a', kind: 'bool', dir: 'in', literal: true },
      { name: 'out', label: '', kind: 'bool', dir: 'out' },
    ],
  },
];

const REGISTRY = new Map(NODE_TYPES.map((t) => [t.key, t]));

export function nodeType(key: string): NodeType {
  const def = REGISTRY.get(key);
  if (!def) throw new Error(`unknown node type: ${key}`);
  return def;
}
