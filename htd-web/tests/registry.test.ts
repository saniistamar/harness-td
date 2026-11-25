import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NODE_TYPES, nodeType, literalDefault, START, MOVE, TARGET } from '../src/editor/registry';
import snapshot from '../src/rust_snapshot.json';

// W6: the Rust catalogue (htd-spacetime/src/language/registry.rs) is the
// authority, and its emitted snapshot (rust_snapshot.json) is the pin —
// this suite reads the FILE, so a module-side drift surfaces as a red test
// the moment rust_snapshot.json is regenerated (or the snapshot goes stale,
// which htd-spacetime's own snapshot test catches first).

type Snap = typeof snapshot;

describe('registry mirror', () => {
  const snap = snapshot as Snap;

  it('covers exactly the Rust catalogue key set from the snapshot', () => {
    const snapKeys = snap.nodes.map((n) => n.key).sort();
    expect(NODE_TYPES.map((t) => t.key).sort()).toEqual(snapKeys);
  });

  it('pins every node tick cost against the snapshot', () => {
    for (const n of snap.nodes) {
      const def = nodeType(n.key);
      expect(def.ticks, n.key).toEqual(n.ticks ?? undefined);
    }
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
    expect(nodeType('flow.fire').fields![0].options).toEqual([...snap.projectiles]);
    expect(nodeType(TARGET).fields![0].options).toEqual([...snap.targetModes]);
    expect(nodeType('value.lead').fields![0].options).toEqual([...snap.projectiles]);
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

  it('the committed snapshot is present and shaped', () => {
    // Read through node:fs to prove the FILE on disk is what vitest resolved.
    const raw = JSON.parse(readFileSync(new URL('../src/rust_snapshot.json', import.meta.url), 'utf8')) as Snap;
    expect(raw.generatedFrom).toBe('htd-spacetime');
    expect(raw.nodes.length).toBeGreaterThan(0);
    expect(raw.maxNodes).toBeGreaterThan(0);
    expect(raw.refusalCodes.length).toBeGreaterThanOrEqual(21);
  });
});
