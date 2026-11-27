import type { CSSProperties } from 'react';

// The shared drawing tokens for the harness-td decks. The pie owns the
// warm temperature; a deck that reads differently overrides it in its own
// theme. The same three faces the game uses are served from the font host.
export const DISPLAY = '"Saira Condensed", "Arial Narrow", sans-serif';
export const BODY = '"Saira", system-ui, sans-serif';
export const MONO = '"Spline Sans Mono", ui-monospace, monospace';

const FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Saira:wght@400;600&family=Saira+Condensed:wght@600;700&family=Spline+Sans+Mono:wght@400;600&display=swap';

export function loadFonts(linkId: string): void {
  if (typeof document === 'undefined') return;
  let link = document.getElementById(linkId) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.id = linkId;
    link.rel = 'stylesheet';
    document.head.appendChild(link);
  }
  if (link.href !== FONT_HREF) link.href = FONT_HREF;
}

// The warm temperature. Token names match htd-web's Board roles so the
// copied layout primitives keep their semantics: ivory is glyph, amberDeep
// is the darker integrity band, danger stays the error and refusal family.
// Sage remains a token for program-live rows elsewhere; this deck carries
// roster state by shape.
export const C = {
  ivory: '#f2e4cf',
  panel: '#241a16',
  surface: '#30231d',
  node: '#1d1512',
  ground: '#140e0c',
  ring: '#45342b',
  ringFaint: '#2c211c',
  muted: '#b49b84',
  amberDeep: '#c37f32',
  amberDim: '#7d5228',
  sage: '#a8c288',
  danger: '#e06a62',
  flowHeader: '#4a3120',
  valueHeader: '#33302f',
} as const;

export const palette = { bg: '#1a1210', text: '#f2e4cf', accent: '#e0a24a' };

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
