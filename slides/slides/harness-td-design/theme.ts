import type { CSSProperties } from 'react';
import type { DesignSystem } from '@open-slide/core';

// The Board's own palette and voice, carried from the design worktree's
// htd-web/src/tokens.ts and DESIGN.md. The game self-hosts Saira and
// Spline Sans Mono; a slide cannot add dependencies, so it asks the font
// host for the same faces and falls back to Arial Narrow / ui-monospace.
export const design: DesignSystem = {
  palette: {
    bg: '#101318',
    text: '#e9e3d3',
    accent: '#ffbe5c',
  },
  fonts: {
    display: '"Saira Condensed", "Arial Narrow", sans-serif',
    body: '"Spline Sans Mono", ui-monospace, monospace',
  },
  typeScale: { hero: 170, body: 36 },
  radius: 4,
};

const FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Saira+Condensed:wght@600;700&family=Spline+Sans+Mono:wght@400;600&display=swap';
const FONT_LINK_ID = 'osd-webfont-harness-td-design';
if (typeof document !== 'undefined') {
  let link = document.getElementById(FONT_LINK_ID) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.id = FONT_LINK_ID;
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }
  if (link.href !== FONT_HREF) link.href = FONT_HREF;
}

export const C = {
  ivory: '#e9e3d3',
  panel: '#151a20',
  surface: '#1e242b',
  node: '#12161b',
  ground: '#0b0d10',
  ring: '#2b2f36',
  ringFaint: '#191d22',
  muted: '#9d9681',
  amberDeep: '#d99a3d',
  amberDim: '#8a5f26',
  sage: '#95bd74',
  danger: '#e2584a',
  flowHeader: '#453a20',
  valueHeader: '#2b323a',
} as const;

export const base: CSSProperties = {
  width: '100%',
  height: '100%',
  boxSizing: 'border-box',
  position: 'relative',
  padding: '120px 120px 100px',
  background: 'var(--osd-bg)',
  color: 'var(--osd-text)',
  fontFamily: 'var(--osd-font-body)',
};

export const kickerStyle: CSSProperties = {
  fontSize: 24,
  color: 'var(--osd-accent)',
  letterSpacing: '0.2em',
  textTransform: 'uppercase',
};

export const headingStyle: CSSProperties = {
  fontFamily: 'var(--osd-font-display)',
  fontSize: 76,
  fontWeight: 700,
  lineHeight: 1.08,
  letterSpacing: '0.02em',
  margin: 0,
  textTransform: 'lowercase',
};

export const ledeStyle: CSSProperties = {
  fontSize: 32,
  lineHeight: 1.45,
  margin: 0,
  maxWidth: 1580,
};

export const plateStyle: CSSProperties = {
  border: `1px solid ${C.ring}`,
  borderRadius: 'var(--osd-radius)',
  background: C.panel,
};

export const labelStyle: CSSProperties = {
  fontSize: 20,
  color: C.muted,
  letterSpacing: '0.16em',
  textTransform: 'uppercase',
};
