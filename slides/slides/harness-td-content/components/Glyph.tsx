import type { CSSProperties } from 'react';
import { C } from '../theme';

// The pie symbol vocabulary — the same four shapes the artifact's `glyph`
// field names. No free-form glyph strings: a mark is one of these four.
export type GlyphName = 'triangle' | 'fork' | 'hexagon' | 'ring';

const PATHS: Record<GlyphName, string> = {
	triangle: 'M0 -26 L22 18 L-22 18 Z',
	fork: 'M0 38 L0 -8 M-17 -24 L-17 6 M0 -30 L0 6 M17 -24 L17 6 M-19 -8 L19 -8',
	hexagon: 'M0 -30 L26 -15 L26 15 L0 30 L-26 15 L-26 -15 Z',
	ring: 'M-32 12 A 32 32 0 0 1 32 12 M-38 20 L38 20',
};

type GlyphProps = {
	name: GlyphName;
	scale?: number;
	stroke?: string;
	width?: number;
	style?: CSSProperties;
};

// Drawn at the origin; the parent positions it with a translate transform.
export default function Glyph({ name, scale = 1, stroke = C.ivory, width = 3, style }: GlyphProps) {
	const common = {
		fill: 'none',
		stroke,
		strokeWidth: width,
		strokeLinecap: 'round' as const,
	};
	return (
		<g transform={`scale(${scale})`} style={style}>
			{name === 'ring' ? <circle {...common} r={24} /> : null}
			<path {...common} d={PATHS[name]} />
			<circle cx={0} cy={0} r={2.5} fill={C.muted} />
		</g>
	);
}
