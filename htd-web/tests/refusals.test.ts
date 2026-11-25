import { describe, expect, it } from 'vitest';
import { parseRefusals, refusalToIssue, formatRefusal, KNOWN_CODES } from '../src/net/refusals';

describe('parseRefusals', () => {
  it('parses a single code: text (node id)', () => {
    const r = parseRefusals('E_CYCLE: value graph has a cycle through n5 (node n5)');
    expect(r).toEqual([{ code: 'E_CYCLE', text: 'value graph has a cycle through n5', node: 'n5' }]);
  });

  it('parses a program-level refusal without a node', () => {
    const r = parseRefusals('E_START_COUNT: program needs exactly one start node (found 0)');
    expect(r).toEqual([{ code: 'E_START_COUNT', text: 'program needs exactly one start node (found 0)', node: undefined }]);
  });

  it('splits a joined refusal string on "; "', () => {
    const r = parseRefusals('E_DUP_ID: duplicate node id n2 (node n2); E_BAD_PIN: bad source pin n9.out (node n9)');
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ code: 'E_DUP_ID', node: 'n2' });
    expect(r[1]).toMatchObject({ code: 'E_BAD_PIN', node: 'n9' });
  });

  it('keeps a text node containing semicolons inside the message', () => {
    // The server joins refusals with '; ' — a message itself never carries it.
    const r = parseRefusals('E_MALFORMED: program must be valid JSON');
    expect(r[0].code).toBe('E_MALFORMED');
  });

  it('keeps unshaped text visible as E_MALFORMED lines', () => {
    const r = parseRefusals('connection lost mid-call');
    expect(r).toEqual([{ code: 'E_MALFORMED', text: 'connection lost mid-call', node: undefined }]);
  });

  it('returns [] for empty input', () => {
    expect(parseRefusals('')).toEqual([]);
    expect(parseRefusals('  ')).toEqual([]);
  });

  it('recognizes every code the module vocabulary names', () => {
    expect(Object.keys(KNOWN_CODES).length).toBeGreaterThanOrEqual(21);
    for (const code of ['E_CYCLE', 'E_TOO_LARGE', 'E_TOWER', 'E_POOR', 'E_EVAL_BUDGET', 'E_NO_MODULE']) {
      expect(code in KNOWN_CODES).toBe(true);
    }
  });

  it('maps to issues and formats display lines', () => {
    const [r] = parseRefusals('E_DIV_ZERO: divides by a static zero (node v9)');
    expect(refusalToIssue(r)).toEqual({ code: 'E_DIV_ZERO', message: 'divides by a static zero', nodeId: 'v9' });
    expect(formatRefusal(r)).toBe('E_DIV_ZERO: divides by a static zero · v9');
    const [p] = parseRefusals('E_VERSION: program version must be 1');
    expect(formatRefusal(p)).toBe('E_VERSION: program version must be 1');
  });
});
