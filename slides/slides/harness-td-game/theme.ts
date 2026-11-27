import type { CSSProperties } from 'react';
import type { DesignSystem } from '@open-slide/core';
import { BODY, C as PieC, DISPLAY, MONO, loadFonts } from '../harness-td-pie/tokens';

// A plain drawing language for mechanics: charcoal, one amber signal,
// ivory glyphs, hairlines. No screen chrome and no skin. The drawing
// tokens are the pie deck's; this theme carries the cool temperature.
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
	sage: '#a8c288',
	danger: '#e06a62',
	flowHeader: '#453a20',
	valueHeader: '#2b323a',
} as const satisfies Record<keyof typeof PieC, string>;

const palette = { bg: '#101318', text: '#e9e3d3', accent: '#ffbe5c' };

export const design: DesignSystem = {
	palette,
	fonts: {
		display: DISPLAY,
		body: BODY,
	},
	typeScale: { hero: 150, body: 26 },
	radius: 4,
};

loadFonts('osd-webfont-harness-td-game');

// The temperature-independent tokens come from the shared module; the
// styles below are the ones that read a temperature colour.
export {
	BODY,
	DISPLAY,
	FRAME_W,
	MARGIN_W,
	MONO,
	base,
	headingStyle,
	kickerStyle,
	ledeStyle,
	monoStyle,
	proseStyle,
} from '../harness-td-pie/tokens';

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
