import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Pie from '../components/Pie';
import { C, DISPLAY, base, citeStyle, kickerStyle, labelStyle, plateStyle, proseStyle } from '../theme';

const Cover: Page = () => (
  <div style={base}>
    <div style={kickerStyle}>VISUAL LANGUAGE · 2026-11-27</div>
    <h1
      style={{
        fontFamily: DISPLAY,
        fontSize: 96,
        fontWeight: 700,
        lineHeight: 1,
        margin: '20px 0 0',
        textTransform: 'lowercase',
      }}
    >
      the pie holds the line
    </h1>
    <p style={{ ...proseStyle, fontSize: 24, maxWidth: 1080, margin: '18px 0 0' }}>
      This deck is the skin. The tower is a pie, the enemy symbols are simple shapes, and every
      screen uses one signal colour. The mechanics live in the game sketchbook.
    </p>
    <div style={{ display: 'flex', gap: 34, marginTop: 26, flex: 1, minHeight: 0 }}>
      <div style={{ width: 700, height: '100%' }}>
        <Frame tag="SCREEN 00 — THE ARENA">
          <Pie
            integrity={82}
            enemies={[
              { kind: 'fork', angle: 210, hp: 0.7 },
              { kind: 'triangle', angle: 325, radius: 190 },
              { kind: 'hexagon', angle: 68 },
              { kind: 'ring', angle: 145, radius: 190 },
            ]}
          />
        </Frame>
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
        <div style={{ ...plateStyle, padding: 18 }}>
          <div style={labelStyle}>what this is</div>
          <p style={{ ...proseStyle, fontSize: 18, margin: '8px 0 0' }}>
            A reading of the screens and the rules in one visual language. Warm ground, cream glyph,
            crust-amber signal. No second accent in the state language.
          </p>
        </div>
        <div style={{ ...plateStyle, padding: 18 }}>
          <div style={labelStyle}>the marks</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 12, ...proseStyle, fontSize: 17 }}>
            <span><Claim kind="settled" />True of the game today.</span>
            <span><Claim kind="proposed" />The skin proposes this drawing or name.</span>
            <span><Claim kind="question" />A decision left open.</span>
          </div>
        </div>
        <div style={{ ...plateStyle, padding: 18, borderColor: 'var(--osd-accent)' }}>
          <div style={{ ...labelStyle, color: 'var(--osd-accent)' }}>the promise</div>
          <div style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: 600, lineHeight: 1.2, marginTop: 8 }}>
            the tower runs the defense as a program — rewrite its modules to survive
          </div>
          <div style={{ ...citeStyle, marginTop: 10 }}>008 R12 · words unchanged</div>
        </div>
        <div style={{ ...citeStyle, marginTop: 'auto', borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
          sources: htd-web/DESIGN.md · htd-web/PRODUCT.md · docs/architecture.md · AGENTS.md
        </div>
      </div>
    </div>
    <Footer />
  </div>
);

export default Cover;
