import type { DesignSystem } from '@open-slide/core';
import { BODY, DISPLAY, loadFonts, palette } from './tokens';

// A Thanksgiving reading of the Board. The drawing language lives in
// ./tokens: coarse line art on a dark ground, one signal colour,
// split-flap discipline. Only the temperature is local.
export * from './tokens';

export const design: DesignSystem = {
  palette,
  fonts: {
    display: DISPLAY,
    body: BODY,
  },
  typeScale: { hero: 150, body: 26 },
  radius: 4,
};

loadFonts('osd-webfont-harness-td-pie');
