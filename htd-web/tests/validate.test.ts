import { describe, expect, it } from 'vitest';
import { validate } from '../src/editor/validate';
import type { ProgramJson } from '../src/editor/types';

const start: ProgramJson = {
  version: 1,
  nodes: [{ id: 'n1', type: 'flow.start', x: 0, y: 0 }],
  edges: [],
};

function prog(mod: (p: ProgramJson) => void): ProgramJson {
  const p = JSON.parse(JSON.stringify(start)) as ProgramJson;
  mod(p);
  return p;
}

function codes(p: unknown): string[] {
  return validate(p, JSON.stringify(p)).map((i) => i.code);
}

describe('light client validator', () => {
  it('accepts the minimal program', () => {
    expect(validate(start, JSON.stringify(start))).toEqual([]);
  });

  it('refuses stale versions', () => {
    expect(codes({ ...start, version: 2 })).toEqual(['E_VERSION']);
  });

  it('refuses malformed shapes', () => {
    expect(codes(null)).toEqual(['E_MALFORMED']);
    expect(codes({ version: 1 })).toEqual(['E_MALFORMED']);
    expect(codes({ version: 1, nodes: [], edges: 'x' })).toEqual(['E_MALFORMED']);
  });

  it('refuses unknown node types with the node id', () => {
    const p = prog((q) => q.nodes.push({ id: 'n2', type: 'value.pow', x: 0, y: 0 }));
    const issues = validate(p, JSON.stringify(p));
    expect(issues.map((i) => i.code)).toEqual(['E_UNKNOWN_NODE']);
    expect(issues[0].nodeId).toBe('n2');
  });

  it('refuses duplicate ids', () => {
    const p = prog((q) => q.nodes.push({ id: 'n1', type: 'flow.start', x: 9, y: 9 }));
    expect(codes(p)).toEqual(['E_DUP_ID']);
  });

  it('refuses missing and extra start nodes', () => {
    expect(codes(prog((q) => { q.nodes = []; }))).toEqual(['E_START_COUNT']);
    const two = prog((q) => q.nodes.push({ id: 'n2', type: 'flow.start', x: 5, y: 5 }));
    expect(codes(two)).toEqual(['E_START_COUNT']);
  });

  it('refuses oversized node counts and payloads', () => {
    const big = prog((q) => {
      q.nodes = Array.from({ length: 257 }, (_, i) => ({ id: `n${i}`, type: 'flow.start', x: 0, y: 0 }));
    });
    expect(codes(big)).toContain('E_TOO_LARGE');
    expect(codes(start)).not.toContain('E_TOO_LARGE'); // 257 nodes, not payload — both paths live in validate
  });

  it('refuses kind mismatches and bad pins', () => {
    const p = prog((q) => {
      q.nodes.push(
        { id: 'n2', type: 'value.heading', x: 0, y: 0 },
        { id: 'n3', type: 'flow.rotate', x: 0, y: 0, fields: {} },
      );
      q.edges.push({ from: { node: 'n1', pin: 'next' }, to: { node: 'n2', pin: 'out' } });
    });
    // n1.next (exec out) → n2.out (number out): bad target pin.
    expect(codes(p)).toContain('E_BAD_PIN');
    const mismatch = prog((q) => {
      q.nodes.push(
        { id: 'n2', type: 'value.heading', x: 0, y: 0 },
        { id: 'n3', type: 'flow.rotate', x: 0, y: 0, fields: {} },
      );
      q.edges.push({ from: { node: 'n1', pin: 'next' }, to: { node: 'n3', pin: 'deg' } });
    });
    expect(codes(mismatch)).toContain('E_KIND_MISMATCH');
  });

  it('refuses exec multi-out and value multi-in', () => {
    const multiOut = prog((q) => {
      q.nodes.push({ id: 'n2', type: 'flow.rotate', x: 0, y: 0, fields: {} });
      q.edges.push(
        { from: { node: 'n1', pin: 'next' }, to: { node: 'n2', pin: 'in' } },
        { from: { node: 'n1', pin: 'next' }, to: { node: 'n2', pin: 'in' } },
      );
    });
    expect(codes(multiOut)).toContain('E_MULTI_OUT');
    const multiIn = prog((q) => {
      q.nodes.push(
        { id: 'n2', type: 'value.heading', x: 0, y: 0 },
        { id: 'n3', type: 'flow.rotate', x: 0, y: 0, fields: {} },
      );
      q.edges.push(
        { from: { node: 'n2', pin: 'out' }, to: { node: 'n3', pin: 'deg' } },
        { from: { node: 'n2', pin: 'out' }, to: { node: 'n3', pin: 'deg' } },
      );
    });
    expect(codes(multiIn)).toContain('E_MULTI_IN');
  });

  it('refuses exec self-loops and static div-zero', () => {
    const selfLoop = prog((q) => {
      q.nodes.push({ id: 'n2', type: 'flow.wait', x: 0, y: 0, fields: { t: 1 } });
      q.edges.push({ from: { node: 'n2', pin: 'next' }, to: { node: 'n2', pin: 'in' } });
    });
    expect(codes(selfLoop)).toContain('E_SELF_LOOP');
    const divZero = prog((q) => {
      q.nodes.push({ id: 'n2', type: 'value.div', x: 0, y: 0 });
    });
    expect(codes(divZero)).toContain('E_DIV_ZERO');
    const wired = prog((q) => {
      q.nodes.push(
        { id: 'n2', type: 'value.div', x: 0, y: 0 },
        { id: 'n3', type: 'value.constant', x: 0, y: 0, fields: { value: 2 } },
      );
      q.edges.push({ from: { node: 'n3', pin: 'out' }, to: { node: 'n2', pin: 'b' } });
    });
    expect(codes(wired)).not.toContain('E_DIV_ZERO');
  });

  it('W5: pre-checks the value cycle client-side (E_CYCLE before any push)', () => {
    const cycle = prog((q) => {
      q.nodes.push(
        { id: 'v1', type: 'value.add', x: 0, y: 0 },
        { id: 'v2', type: 'value.add', x: 0, y: 0 },
      );
      q.edges.push(
        { from: { node: 'v1', pin: 'out' }, to: { node: 'v2', pin: 'a' } },
        { from: { node: 'v2', pin: 'out' }, to: { node: 'v1', pin: 'a' } },
      );
    });
    const issues = validate(cycle, JSON.stringify(cycle));
    expect(issues.map((i) => i.code)).toContain('E_CYCLE');
    expect(issues.find((i) => i.code === 'E_CYCLE')?.nodeId).toBe('v1');
    // A diamond (shared producer, no cycle) stays clean — exactly the
    // server's reachability semantics.
    const diamond = prog((q) => {
      q.nodes.push(
        { id: 'v0', type: 'value.constant', x: 0, y: 0, fields: { value: 2 } },
        { id: 'v1', type: 'value.add', x: 0, y: 0 },
        { id: 'v2', type: 'value.add', x: 0, y: 0 },
      );
      q.edges.push(
        { from: { node: 'v0', pin: 'out' }, to: { node: 'v1', pin: 'a' } },
        { from: { node: 'v0', pin: 'out' }, to: { node: 'v2', pin: 'a' } },
        { from: { node: 'v1', pin: 'out' }, to: { node: 'v2', pin: 'b' } },
      );
    });
    expect(codes(diamond)).not.toContain('E_CYCLE');
  });

  it('W5: wired-b accounting counts RAW edges, matching compile.rs', () => {
    // A wire into b from a node that does not exist: the server sees the raw
    // edge (no E_DIV_ZERO; the missing node is refused separately), so the
    // editor must too — the old client dropped invalid edges from its
    // accounting and flagged a phantom div-zero.
    const p = prog((q) => {
      q.nodes.push({ id: 'n2', type: 'value.div', x: 0, y: 0, fields: {} });
      q.edges.push({ from: { node: 'ghost', pin: 'out' }, to: { node: 'n2', pin: 'b' } });
    });
    expect(codes(p)).not.toContain('E_DIV_ZERO');
    expect(codes(p)).toContain('E_BAD_PIN');
  });

  it('sorts per-node errors before program-level ones', () => {
    const p = prog((q) => q.nodes.push({ id: 'n2', type: 'nope', x: 0, y: 0 }));
    const issues = validate({ ...p, edges: 'x' }, JSON.stringify(p));
    expect(issues[issues.length - 1].code).toBe('E_MALFORMED');
  });
});
