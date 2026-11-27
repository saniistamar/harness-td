import type { CSSProperties } from 'react';
import type { DesignSystem } from '@open-slide/core';

// The Board's own language, carried from htd-web/src/tokens.ts and
// DESIGN.md. A slide cannot add dependencies, so the font host serves the
// same three faces the game self-hosts: Saira Condensed for display, Saira
// for prose, Spline Sans Mono for labels and data.
export const DISPLAY = '"Saira Condensed", "Arial Narrow", sans-serif';
export const BODY = '"Saira", system-ui, sans-serif';
export const MONO = '"Spline Sans Mono", ui-monospace, monospace';

export const design: DesignSystem = {
  palette: {
    bg: '#101318',
    text: '#e9e3d3',
    accent: '#ffbe5c',
  },
  fonts: {
    display: DISPLAY,
    body: BODY,
  },
  typeScale: { hero: 150, body: 26 },
  radius: 4,
};

const FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Saira:wght@400;600&family=Saira+Condensed:wght@600;700&family=Spline+Sans+Mono:wght@400;600&display=swap';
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

export const FRAME_W = 1232;
export const MARGIN_W = 470;

export const base: CSSProperties = {
  width: '100%',
  height: '100%',
  boxSizing: 'border-box',
  position: 'relative',
  padding: '74px 92px 90px',
  background: 'var(--osd-bg)',
  color: 'var(--osd-text)',
  fontFamily: BODY,
  display: 'flex',
  flexDirection: 'column',
};

export const kickerStyle: CSSProperties = {
  fontFamily: MONO,
  fontSize: 17,
  lineHeight: 1.2,
  color: 'var(--osd-accent)',
  letterSpacing: '0.2em',
  textTransform: 'uppercase',
};

export const headingStyle: CSSProperties = {
  fontFamily: DISPLAY,
  fontSize: 64,
  fontWeight: 700,
  lineHeight: 1.02,
  letterSpacing: '0.01em',
  margin: 0,
  textTransform: 'lowercase',
};

export const ledeStyle: CSSProperties = {
  fontFamily: BODY,
  fontSize: 24,
  lineHeight: 1.4,
  margin: 0,
  maxWidth: 1250,
};

export const plateStyle: CSSProperties = {
  border: `1px solid ${C.ring}`,
  borderRadius: 'var(--osd-radius)',
  background: C.panel,
};

export const labelStyle: CSSProperties = {
  fontFamily: MONO,
  fontSize: 14,
  lineHeight: 1.4,
  color: C.muted,
  letterSpacing: '0.16em',
  textTransform: 'uppercase',
};

export const monoStyle: CSSProperties = {
  fontFamily: MONO,
  fontSize: 15,
  lineHeight: 1.5,
};

export const proseStyle: CSSProperties = {
  fontFamily: BODY,
  fontSize: 19,
  lineHeight: 1.45,
};

export const citeStyle: CSSProperties = {
  fontFamily: MONO,
  fontSize: 12,
  lineHeight: 1.4,
  color: C.muted,
  letterSpacing: '0.02em',
};

export const tagStyle: CSSProperties = {
  position: 'absolute',
  fontFamily: MONO,
  fontSize: 13,
  lineHeight: 1.4,
  color: C.muted,
  letterSpacing: '0.08em',
};
