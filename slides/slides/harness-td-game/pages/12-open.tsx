import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, monoStyle, proseStyle } from '../theme';

const QUESTIONS = [
  'What happens to a world nobody watches? The game freezes on pause; attendance is undecided.',
  'How is play mode gated? Viewing stays open; the mechanism is undecided.',
  'Should wave modifiers surface in the client? They exist server-side but are not shown yet.',
  'Should the oracle consult be visible to a program as a value, or stay a side effect?',
] as const;

const Open: Page = () => (
  <div style={base}>
    <Head
      kicker="12 · open"
      title="four questions, no answers"
      lede="These are real gaps in the decision trail. They stay open here rather than becoming invented rules."
    />
    <Spread
      frame={
        <Frame tag="MECHANISM 12 — DECISION GAPS">
          <div style={{ padding: '22px 26px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
            {QUESTIONS.map((q, i) => (
              <div key={q} style={{ display: 'flex', gap: 14, alignItems: 'baseline', padding: '19px 0', borderTop: i === 0 ? undefined : `1px solid ${C.ring}` }}>
                <span style={{ fontFamily: MONO, fontSize: 13, color: C.muted }}>0{i + 1}</span>
                <Claim kind="question" />
                <span style={{ ...proseStyle, fontSize: 18 }}>{q}</span>
              </div>
            ))}
            <div style={{ flex: 1 }} />
            <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 14 }}>
              <div style={{ fontFamily: DISPLAY, fontSize: 27, fontWeight: 600 }}>
                the sketch is a reading of the source, not a second source
              </div>
              <div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 8 }}>
                dated 2026-11-27 · source wins on disagreement
              </div>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="source" cite="htd-web/PRODUCT.md § Open product decision">
        <Claim kind="question" />
        Attendance and gating are product calls. The game does not decide them; neither does this deck.
      </Margin>
      <Margin kind="rule" cite="PRODUCT.md § Capabilities; 008 Current state">
        <Claim kind="settled" />
        Wave modifiers are in the module and the generated bindings. The UI does not surface them yet.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Open;
