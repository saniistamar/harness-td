// D4 look tokens — THE design surface. Every color, size, spacing, motion
// curve the field and HUD draw with lives here; nothing else may carry a
// magic number. style.css reads the same values through the CSS variables
// `applyTokens()` injects at boot, so a retune lands everywhere at once.

export const PALETTE = {
  /** The near-mono base: deep blue-charcoal field. */
  bg: '#0b0f14',
  field: '#0d1219',
  ring: '#233244',
  ringFaint: '#161f2b',
  fg: '#d7dee6',
  muted: '#8a97a5',
  /** The one accent everything radiating carries. */
  accent: '#53b6f0',
  accentDim: '#2b5d80',
  danger: '#e5534b',
  ok: '#59c96b',
  warn: '#f0a353',
  tower: '#9fb2c6',
} as const;

export const ARENA = {
  /** World units — mirror of htd-spacetime/src/geom.rs. */
  radius: 800,
  pad: 40,
  towerRadius: 30,
  /** Screen margin around the spawn rim, in world units. */
  margin: 110,
  /** Concentric guide rings between tower and rim. */
  guideRings: [250, 480, 660],
} as const;

export const MOTION = {
  /** Server tick — the interpolation quantum. */
  tickMs: 50,
  /** Kill burst lifetime. */
  burstMs: 420,
  /** Spawn pulse lifetime at the rim. */
  spawnPulseMs: 650,
  /** Staged-swap pulse on a module. */
  swapPulseMs: 900,
  /** Resume-beat overlay fade. */
  resumeFadeMs: 480,
  /** HUD text refresh. */
  hudMs: 100,
  /** Executing-node highlight sample rate (~5 Hz, D7). */
  highlightMs: 200,
  /** Debounce for pushing program edits to the server. */
  pushDebounceMs: 300,
  /** Refusal toast lifetime. */
  toastMs: 6000,
  /** HUD integrity warning threshold. */
  integrityWarn: 35,
} as const;

/** Easing curves for the decays above: 0→1 elapsed ratio, 1→0 value. */
export const CURVES = {
  /** Fast out, soft tail — bursts and pulses. */
  out: (t: number): number => 1 - (1 - t) * (1 - t),
  /** Linear — tracers and beams. */
  linear: (t: number): number => 1 - t,
} as const;

/** Enemy glyph radii, in world units (row `r` is authoritative; these are fallbacks). */
export const GLYPH = {
  chaser: { r: 10, sides: 3 },
  swarm: { r: 7, sides: 4 },
  tank: { r: 14, sides: 6 },
  /** Tower integrity ring width. */
  towerRingW: 5,
  /** Module body size (rounded square half-extent). */
  moduleHalf: 14,
  /** Projectile dot radii. */
  bolt: 3.5,
  shell: 5.5,
  /** Beam tracer width. */
  beamW: 2.5,
  /** Target-line width. */
  targetW: 1.5,
} as const;

/** Inject the tokens as CSS custom properties so DOM styling and canvas
 * drawing share one source. */
export function applyTokens(): void {
  const vars = [
    ['--bg', PALETTE.bg],
    ['--panel', '#141b24'],
    ['--border', PALETTE.ring],
    ['--fg', PALETTE.fg],
    ['--muted', PALETTE.muted],
    ['--accent', PALETTE.accent],
    ['--accent-dim', PALETTE.accentDim],
    ['--error', PALETTE.danger],
    ['--ok', PALETTE.ok],
    ['--warn', PALETTE.warn],
  ];
  const style = document.createElement('style');
  style.textContent = `:root { ${vars.map(([k, v]) => `${k}: ${v};`).join(' ')} }`;
  document.head.append(style);
}
