import { describe, expect, it } from 'vitest';
import { compileProgram } from '../src/engine';
import { HUNTER, SPINNER, SWEEPER } from '../src/examples';
import { e, n, prog } from './helpers';

const messages = (p: Parameters<typeof compileProgram>[0]) => {
  const r = compileProgram(p);
  if (r.ok) return [];
  return r.errors.map((x) => x.message);
};

describe('validation', () => {
  it('accepts the shipped examples', () => {
    for (const ex of [SPINNER, SWEEPER, HUNTER]) {
      const r = compileProgram(ex);
      expect(r.ok, r.ok ? '' : r.errors.map((x) => x.message).join('; ')).toBe(true);
    }
  });

  it('rejects a program without exactly one start', () => {
    expect(messages(prog([n('a', 'flow.rotate', { deg: 1 })]))).toEqual(
      [expect.stringMatching(/exactly one start/)],
    );
    const two = prog([n('s1', 'flow.start'), n('s2', 'flow.start')]);
    expect(messages(two)).toEqual([expect.stringMatching(/exactly one start/)]);
  });

  it('rejects pin kind mismatches', () => {
    const m = messages(prog([n('s', 'flow.start'), n('r', 'flow.rotate')], [e('s', 'next', 'r', 'deg')]));
    expect(m).toEqual([expect.stringMatching(/kind mismatch/)]);
  });

  it('rejects exec pins with more than one outgoing wire', () => {
    const m = messages(
      prog(
        [n('s', 'flow.start'), n('r1', 'flow.rotate'), n('r2', 'flow.rotate')],
        [e('s', 'next', 'r1', 'in'), e('s', 'next', 'r2', 'in')],
      ),
    );
    expect(m).toEqual([expect.stringMatching(/2 outgoing/)]);
  });

  it('rejects value inputs with more than one incoming wire', () => {
    const m = messages(
      prog(
        [n('c1', 'value.constant', { value: 1 }), n('c2', 'value.constant', { value: 2 }), n('add', 'value.add')],
        [e('c1', 'out', 'add', 'a'), e('c2', 'out', 'add', 'a')],
      ),
    );
    expect(m).toContainEqual(expect.stringMatching(/2 incoming/));
  });

  it('rejects value graph cycles', () => {
    const m = messages(
      prog(
        [n('not', 'value.not'), n('and', 'value.and')],
        [e('not', 'out', 'and', 'a'), e('and', 'out', 'not', 'a')],
      ),
    );
    expect(m).toContainEqual(expect.stringMatching(/cycle/));
  });

  it('rejects exec self-loops', () => {
    const m = messages(
      prog(
        [n('s', 'flow.start'), n('r', 'flow.rotate')],
        [e('s', 'next', 'r', 'in'), e('r', 'next', 'r', 'in')],
      ),
    );
    expect(m).toEqual([expect.stringMatching(/self-loop/)]);
  });

  it('rejects unknown node types and bad pins', () => {
    expect(messages(prog([n('x', 'flow.laser')]))).toContainEqual(expect.stringMatching(/unknown node type/));
    const bad = prog([n('s', 'flow.start'), n('r', 'flow.rotate')], [e('s', 'next', 'r', 'nope')]);
    expect(messages(bad)).toContainEqual(expect.stringMatching(/bad target pin/));
  });

  it('rejects malformed payloads', () => {
    expect(messages({ version: 2, nodes: [], edges: [] } as never)).toEqual([
      expect.stringMatching(/version:1/),
    ]);
  });
});
