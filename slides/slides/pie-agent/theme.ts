import type { DesignSystem } from '@open-slide/core';
import { BODY, DISPLAY } from '../harness-td-pie/tokens';

// The player's seat reads in the pie's own temperature. The drawing
// tokens are the pie deck's; this deck adds no palette and no face.
export {
	BODY,
	C,
	DISPLAY,
	FRAME_W,
	MARGIN_W,
	MONO,
	base,
	citeStyle,
	headingStyle,
	kickerStyle,
	labelStyle,
	ledeStyle,
	monoStyle,
	plateStyle,
	proseStyle,
	tagStyle,
} from '../harness-td-pie/tokens';

export const design: DesignSystem = {
	palette: { bg: '#1a1210', text: '#f2e4cf', accent: '#e0a24a' },
	fonts: {
		display: DISPLAY,
		body: BODY,
	},
	typeScale: { hero: 150, body: 26 },
	radius: 4,
};

