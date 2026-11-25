import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../src/examples';
import { runScenario } from '../src/harness/scenarios';

// Wholeness pins: the language must be able to defend the lane. These run
// the same deterministic scenarios as `pnpm run sim` (seed 2026).

describe('harness', () => {
  it('guard holds the lane in every situation', () => {
    for (const situation of ['stream', 'rush', 'tanks']) {
      const r = runScenario('guard', EXAMPLES.guard, situation, 3000, 2026);
      expect(r.leaked, `${situation}: ${r.killed} killed, ${r.error ?? ''}`).toBe(0);
      expect(r.firstKillTick, situation).toBeLessThan(300);
    }
  });

  it('sentry holds the lane with a single gated beam', () => {
    for (const situation of ['stream', 'rush', 'tanks']) {
      const r = runScenario('sentry', EXAMPLES.sentry, situation, 3000, 2026);
      expect(r.leaked, situation).toBe(0);
    }
  });

  it('hunter holds slow situations but folds under a swarm (the teaching contrast)', () => {
    const stream = runScenario('hunter', EXAMPLES.hunter, 'stream', 3000, 2026);
    expect(stream.leaked).toBe(0);
    const tanks = runScenario('hunter', EXAMPLES.hunter, 'tanks', 3000, 2026);
    expect(tanks.leaked).toBe(0);
    const rush = runScenario('hunter', EXAMPLES.hunter, 'rush', 3000, 2026);
    expect(rush.leaked).toBeGreaterThan(50);
    expect(rush.killed).toBeGreaterThan(0);
  });

  it('spinner never lands a hit: its bolts never cross the lane', () => {
    const r = runScenario('spinner', EXAMPLES.spinner, 'stream', 3000, 2026);
    expect(r.hits).toBe(0);
    expect(r.killed).toBe(0);
  });

  it('sweeper connects but cannot kill: bolts chip 1 of 3 hp', () => {
    const r = runScenario('sweeper', EXAMPLES.sweeper, 'stream', 3000, 2026);
    expect(r.hits).toBeGreaterThan(30);
    expect(r.killed).toBe(0);
  });
});
