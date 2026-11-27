import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, monoStyle, proseStyle } from '../theme';

const QUESTIONS = [
  'Where does the steering surface live? It is outside htd-web and undecided.',
  'How much of the agent session should the read-only inspector expose?',
  'Given attended time only, what should the paused plate promise?',
  'The boundary roll already shows the event tag and multiplier copy. Should numeric multipliers and mix shifts get a readout of their own?',
  'Should the oracle consult be visible to a program as a value, or stay a side effect?',
] as const;

const Open: Page = () => (
  <div style={base}>
    <Head
      kicker="14 · open"
      title="five questions, no answers"
      lede="These are real gaps in the decision trail. They stay open here rather than becoming invented rules."
    />
    <Spread
      frame={
        <Frame tag="MECHANISM 14 — DECISION GAPS">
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
                screens: harness-td-pie · dated 2026-11-27 · source wins
              </div>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="source" cite="harness-td-game · this spread">
        <Claim kind="question" />
        The pause freeze is settled: the world stops. What the paused plate promises, and how deep
        the inspector goes, are product calls. The game does not decide them; neither does this deck.
      </Margin>
      <Margin kind="rule" cite="PRODUCT.md § Capabilities; 008 Current state">
        <Claim kind="settled" />
        The boundary roll already shows the event tag and multiplier copy. The open question is
        whether numeric multipliers and mix shifts get a readout of their own.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Open;
