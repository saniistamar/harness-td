import { describe, expect, it } from 'vitest';
import { Library } from '../src/state/library';
import type { ProgramJson } from '../src/editor/types';

function memoryStore(): {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
} {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
}

const prog: ProgramJson = {
  version: 1,
  nodes: [{ id: 'n1', type: 'flow.start', x: 0, y: 0 }],
  edges: [],
};

describe('program library', () => {
  it('saves, lists, and loads by name', () => {
    const lib = new Library(memoryStore());
    lib.save('guard-rewrite', prog);
    const list = lib.list();
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('guard-rewrite');
    const res = lib.load('guard-rewrite');
    expect(res.entry?.program).toEqual(prog);
  });

  it('overwrites same-name entries and preserves order', () => {
    const lib = new Library(memoryStore());
    lib.save('a', prog);
    lib.save('b', prog);
    lib.save('a', { ...prog, edges: [] });
    const names = lib.list().map((e) => e.name);
    expect(names).toEqual(['b', 'a']);
  });

  it('removes entries', () => {
    const lib = new Library(memoryStore());
    lib.save('x', prog);
    lib.remove('x');
    expect(lib.list()).toEqual([]);
    expect(lib.load('x').entry).toBeUndefined();
  });

  it('refuses stale versions on load', () => {
    const lib = new Library(memoryStore());
    const stale: ProgramJson = { version: 0, nodes: [], edges: [] };
    lib.save('ancient', stale);
    const res = lib.load('ancient');
    expect(res.stale).toBe(true);
    expect(res.entry).toBeUndefined();
  });

  it('survives corrupt storage', () => {
    const store = memoryStore();
    store.setItem('htd-web.library.v1', '{not json');
    expect(new Library(store).list()).toEqual([]);
    store.setItem('htd-web.library.v1', JSON.stringify({ nope: true }));
    expect(new Library(store).list()).toEqual([]);
    store.setItem('htd-web.library.v1', JSON.stringify([null, { name: 'ok', savedAt: 1, program: prog }]));
    const list = new Library(store).list();
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('ok');
  });
});
