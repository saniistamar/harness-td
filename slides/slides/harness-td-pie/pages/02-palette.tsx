import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, BODY, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const SWATCHES = [
  ['ground', '#1a1210'],
  ['panel', '#241a16'],
  ['surface', '#30231d'],
  ['glyph', '#f2e4cf'],
  ['signal', '#e0a24a'],
  ['muted', '#b49b84'],
  ['error', '#cf5a55'],
  ['live', '#9ab27a'],
] as const;

const Palette: Page = () => (
  <div style={base}>
    <Head
      kicker="01 · the language"
      title="warm ground, one signal"
      lede="The temperature changes; the discipline does not. One signal colour, one error colour, one live colour."
    />
    <Spread
      frame={
        <Frame tag="LANGUAGE 01 — COLORS AND TYPE">
          <div style={{ padding: '24px 28px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
            <div style={labelStyle}>palette</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginTop: 12 }}>
              {SWATCHES.map(([name, hex]) => (
                <div key={name} style={{ border: `1px solid ${C.ring}`, background: C.surface }}>
                  <div style={{ height: 68, background: hex, borderBottom: `1px solid ${C.ring}` }} />
                  <div style={{ padding: '7px 10px' }}>
                    <div style={{ ...monoStyle, fontSize: 12 }}>{name}</div>
                    <div style={{ fontFamily: MONO, fontSize: 10, color: C.muted }}>{hex}</div>
                  </div>
                </div>
              ))}
            </div>
            <div style={labelStyle}>three faces</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginTop: 12 }}>
              <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
                <div style={{ fontFamily: DISPLAY, fontSize: 44, fontWeight: 700, lineHeight: 1 }}>wave 01</div>
                <div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 8 }}>Saira Condensed · display</div>
              </div>
              <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
                <div style={{ fontFamily: BODY, fontSize: 20 }}>The defense is a program.</div>
                <div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 8 }}>Saira · prose</div>
              </div>
              <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
                <div style={{ fontFamily: MONO, fontSize: 16 }}>integrity 100 · resource 30</div>
                <div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 8 }}>Spline Sans Mono · data</div>
              </div>
            </div>
            <div style={{ flex: 1 }} />
            <div style={{ ...monoStyle, fontSize: 13, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 12 }}>
              <Claim kind="proposed" />roast ground replaces charcoal; glyphs and roles stay
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="system" cite="DESIGN.md § Colors; § Typography">
        Amber stays the single signal. Sage means program-live; danger red means integrity bands and
        refusals. The Board's type roles are unchanged.
      </Margin>
      <Margin kind="skin" cite="harness-td-pie · this spread">
        <Claim kind="proposed" />
        The warm shift lives in the ground and the glyph. No gradient, glass or second accent enters
        the UI's state language.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Palette;
