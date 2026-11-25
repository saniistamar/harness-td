import type { ProgramJson } from './engine/types';

// Example turret programs. All four are valid programs and typecheck as
// ProgramJson — the harness (pnpm run sim) scores them across situations.

/**
 * The lane guard. Beams are instant, so it aims once straight down the lane
 * (rotate 90°) and then never stops firing. The `if(tick < 1)` gate is the
 * init idiom: without it the dead-end restart would re-run rotate and spin
 * the heading forever.
 */
export const SENTRY: ProgramJson = {
  version: 1,
  nodes: [
    { id: 'n1', type: 'flow.start', x: 40, y: 180 },
    { id: 'n2', type: 'flow.if', x: 280, y: 180 },
    { id: 'n3', type: 'flow.rotate', x: 520, y: 100, fields: { deg: 90 } },
    { id: 'n4', type: 'flow.fire', x: 740, y: 180, fields: { projectile: 'beam' } },
    { id: 'v1', type: 'value.tick', x: 40, y: 320 },
    { id: 'v2', type: 'value.lt', x: 280, y: 380, fields: { b: 1 } },
  ],
  edges: [
    { from: { node: 'n1', pin: 'next' }, to: { node: 'n2', pin: 'in' } },
    { from: { node: 'n2', pin: 'true' }, to: { node: 'n3', pin: 'in' } },
    { from: { node: 'n3', pin: 'next' }, to: { node: 'n4', pin: 'in' } },
    { from: { node: 'n2', pin: 'false' }, to: { node: 'n4', pin: 'in' } },
    { from: { node: 'n4', pin: 'next' }, to: { node: 'n2', pin: 'in' } },
    { from: { node: 'v1', pin: 'out' }, to: { node: 'v2', pin: 'a' } },
    { from: { node: 'v2', pin: 'out' }, to: { node: 'n2', pin: 'cond' } },
  ],
};

/**
 * The marksman. When an enemy is inside 450 units it turns to the intercept
 * bearing (`enemy lead` for a shell, minus current heading) and fires a
 * splash shell; otherwise it sweeps 20° looking for targets.
 */
export const HUNTER: ProgramJson = {
  version: 1,
  nodes: [
    { id: 'n1', type: 'flow.start', x: 40, y: 120 },
    { id: 'n2', type: 'flow.if', x: 280, y: 120 },
    { id: 'n3', type: 'flow.rotate', x: 520, y: 40 },
    { id: 'n4', type: 'flow.fire', x: 740, y: 40, fields: { projectile: 'shell' } },
    { id: 'n5', type: 'flow.rotate', x: 520, y: 260, fields: { deg: 20 } },
    { id: 'v1', type: 'value.distance', x: 40, y: 320 },
    { id: 'v2', type: 'value.lt', x: 280, y: 380, fields: { b: 450 } },
    { id: 'v3', type: 'value.lead', x: 40, y: 460, fields: { projectile: 'shell' } },
    { id: 'v4', type: 'value.heading', x: 40, y: 540 },
    { id: 'v5', type: 'value.sub', x: 280, y: 500 },
  ],
  edges: [
    { from: { node: 'n1', pin: 'next' }, to: { node: 'n2', pin: 'in' } },
    { from: { node: 'n2', pin: 'true' }, to: { node: 'n3', pin: 'in' } },
    { from: { node: 'n3', pin: 'next' }, to: { node: 'n4', pin: 'in' } },
    { from: { node: 'n4', pin: 'next' }, to: { node: 'n2', pin: 'in' } },
    { from: { node: 'n2', pin: 'false' }, to: { node: 'n5', pin: 'in' } },
    { from: { node: 'n5', pin: 'next' }, to: { node: 'n2', pin: 'in' } },
    { from: { node: 'v1', pin: 'out' }, to: { node: 'v2', pin: 'a' } },
    { from: { node: 'v2', pin: 'out' }, to: { node: 'n2', pin: 'cond' } },
    { from: { node: 'v3', pin: 'out' }, to: { node: 'v5', pin: 'a' } },
    { from: { node: 'v4', pin: 'out' }, to: { node: 'v5', pin: 'b' } },
    { from: { node: 'v5', pin: 'out' }, to: { node: 'n3', pin: 'deg' } },
  ],
};

/** The cheap chip shot. Sweeps continuously, firing bolts — fast but weak. */
export const SWEEPER: ProgramJson = {
  version: 1,
  nodes: [
    { id: 'n1', type: 'flow.start', x: 40, y: 180 },
    { id: 'n2', type: 'flow.rotate', x: 280, y: 160, fields: { deg: 15 } },
    { id: 'n3', type: 'flow.fire', x: 520, y: 160, fields: { projectile: 'bolt' } },
  ],
  edges: [
    { from: { node: 'n1', pin: 'next' }, to: { node: 'n2', pin: 'in' } },
    { from: { node: 'n2', pin: 'next' }, to: { node: 'n3', pin: 'in' } },
  ],
};

/** The naive baseline. Fires horizontally — its bolts never cross the lane. */
export const SPINNER: ProgramJson = {
  version: 1,
  nodes: [
    { id: 'n1', type: 'flow.start', x: 40, y: 180 },
    { id: 'n2', type: 'flow.rotate', x: 280, y: 160, fields: { deg: 180 } },
    { id: 'n3', type: 'flow.fire', x: 520, y: 160, fields: { projectile: 'bolt' } },
    { id: 'n4', type: 'flow.wait', x: 740, y: 160, fields: { t: 10 } },
  ],
  edges: [
    { from: { node: 'n1', pin: 'next' }, to: { node: 'n2', pin: 'in' } },
    { from: { node: 'n2', pin: 'next' }, to: { node: 'n3', pin: 'in' } },
    { from: { node: 'n3', pin: 'next' }, to: { node: 'n4', pin: 'in' } },
  ],
};

/**
 * The full defense. Two tiers: beam anything inside 220 units, lead-aim
 * shells at anything inside 500, sweep when the field is empty. The
 * distance read fans out into both gates — the composability showpiece.
 */
export const GUARD: ProgramJson = {
  version: 1,
  nodes: [
    { id: 'n1', type: 'flow.start', x: 40, y: 120 },
    { id: 'n2', type: 'flow.if', x: 260, y: 120 },
    { id: 'n3', type: 'flow.fire', x: 500, y: 40, fields: { projectile: 'beam' } },
    { id: 'n4', type: 'flow.if', x: 260, y: 280 },
    { id: 'n5', type: 'flow.rotate', x: 500, y: 220 },
    { id: 'n6', type: 'flow.fire', x: 740, y: 220, fields: { projectile: 'shell' } },
    { id: 'n7', type: 'flow.rotate', x: 500, y: 420, fields: { deg: 20 } },
    { id: 'v1', type: 'value.distance', x: 40, y: 540 },
    { id: 'v2', type: 'value.lt', x: 260, y: 600, fields: { b: 220 } },
    { id: 'v3', type: 'value.lt', x: 260, y: 700, fields: { b: 500 } },
    { id: 'v4', type: 'value.lead', x: 40, y: 780, fields: { projectile: 'shell' } },
    { id: 'v5', type: 'value.heading', x: 40, y: 860 },
    { id: 'v6', type: 'value.sub', x: 500, y: 660 },
  ],
  edges: [
    { from: { node: 'n1', pin: 'next' }, to: { node: 'n2', pin: 'in' } },
    { from: { node: 'n2', pin: 'true' }, to: { node: 'n3', pin: 'in' } },
    { from: { node: 'n3', pin: 'next' }, to: { node: 'n2', pin: 'in' } },
    { from: { node: 'n2', pin: 'false' }, to: { node: 'n4', pin: 'in' } },
    { from: { node: 'n4', pin: 'true' }, to: { node: 'n5', pin: 'in' } },
    { from: { node: 'n5', pin: 'next' }, to: { node: 'n6', pin: 'in' } },
    { from: { node: 'n6', pin: 'next' }, to: { node: 'n2', pin: 'in' } },
    { from: { node: 'n4', pin: 'false' }, to: { node: 'n7', pin: 'in' } },
    { from: { node: 'n7', pin: 'next' }, to: { node: 'n2', pin: 'in' } },
    { from: { node: 'v1', pin: 'out' }, to: { node: 'v2', pin: 'a' } },
    { from: { node: 'v2', pin: 'out' }, to: { node: 'n2', pin: 'cond' } },
    { from: { node: 'v1', pin: 'out' }, to: { node: 'v3', pin: 'a' } },
    { from: { node: 'v3', pin: 'out' }, to: { node: 'n4', pin: 'cond' } },
    { from: { node: 'v4', pin: 'out' }, to: { node: 'v6', pin: 'a' } },
    { from: { node: 'v5', pin: 'out' }, to: { node: 'v6', pin: 'b' } },
    { from: { node: 'v6', pin: 'out' }, to: { node: 'n5', pin: 'deg' } },
  ],
};

export const EXAMPLES: Record<string, ProgramJson> = {
  guard: GUARD,
  sentry: SENTRY,
  hunter: HUNTER,
  sweeper: SWEEPER,
  spinner: SPINNER,
};
