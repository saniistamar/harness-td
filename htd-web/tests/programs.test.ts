import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXAMPLES, clearProgram } from '../src/editor/programs';
import { validate } from '../src/editor/validate';

/** Extract the r#"..."# program constants from the module source so the
 * editor's example ports are pinned byte-equal (after JSON parse) to what
 * the server ships. */
function serverProgram(name: string): unknown {
  const src = readFileSync(new URL('../../htd-spacetime/src/programs.rs', import.meta.url), 'utf8');
  const m = new RegExp(`pub const ${name.toUpperCase()}: &str = r#"(.*?)"#;`, 's').exec(src);
  if (!m) throw new Error(`programs.rs has no ${name}`);
  return JSON.parse(m[1]);
}

describe('example program ports', () => {
  for (const [name, rustName] of Object.entries({
    spinner: 'spinner',
    sweeper: 'sweeper',
    sentry: 'sentry',
    hunter: 'hunter',
    mixed: 'mixed',
    relocate: 'relocate',
    guard: 'guard',
  })) {
    it(`port of ${rustName} matches the server source`, () => {
      expect(EXAMPLES[name]).toEqual(serverProgram(rustName));
    });
  }

  it('every example passes the light validator', () => {
    for (const [name, prog] of Object.entries(EXAMPLES)) {
      const issues = validate(prog, JSON.stringify(prog));
      expect(issues, name).toEqual([]);
    }
  });

  it('the clear program is a valid start-only program', () => {
    const clear = clearProgram();
    expect(validate(clear, JSON.stringify(clear))).toEqual([]);
    expect(clear.nodes).toHaveLength(1);
    expect(clear.nodes[0].type).toBe('flow.start');
    expect(clear.edges).toHaveLength(0);
  });
});
