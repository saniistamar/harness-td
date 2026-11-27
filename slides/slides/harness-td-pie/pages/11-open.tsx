import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, monoStyle, proseStyle } from '../theme';

const QUESTIONS = [
  'Does the ring around the pie still read as health?',
  'Are the four symbols distinct at demo distance?',
  'Does the warm palette hold up on a screen seen from across the room?',
  'Does the integrity bar stay the only coloured counter on the board?',
  'How much slice detail before the drawing becomes food illustration?',
] as const;

const Open: Page = () => (
  <div style={base}>
    <Head
      kicker="10 · open"
      title="five things to decide"
      lede="Questions about the drawing, not the engine. Each one can change a page here without touching the game."
    />
    <Spread
      frame={
        <Frame tag="LANGUAGE 06 — BEFORE IMPLEMENTATION">
          <div style={{ padding: '22px 26px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
            {QUESTIONS.map((q, i) => (
              <div key={q} style={{ display: 'flex', gap: 14, alignItems: 'baseline', padding: '14px 0', borderTop: i === 0 ? undefined : `1px solid ${C.ring}` }}>
                <span style={{ fontFamily: MONO, fontSize: 13, color: C.muted }}>0{i + 1}</span>
                <Claim kind="question" />
                <span style={{ ...proseStyle, fontSize: 18 }}>{q}</span>
              </div>
            ))}
            <div style={{ flex: 1 }} />
            <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 14 }}>
              <div style={{ fontFamily: DISPLAY, fontSize: 27, fontWeight: 600 }}>
                a second skin for the same world — never a second ruleset
              </div>
              <div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 8 }}>
                sources win · dated 2026-11-27
              </div>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="screen" cite="DESIGN.md § Do's and Don'ts">
        <Claim kind="settled" />
        The incumbent forbids gradients, glass and a second accent. Any answer that adds one must
        supersede that decision, not quietly ignore it.
      </Margin>
      <Margin kind="rule" cite="harness-td-game/14; PRODUCT.md § Brand Commitments">
        <Claim kind="settled" />
        The name stays lowercase harness-td and the voice stays present-tense and unadorned. The skin
        changes neither. Inspector depth is a product call and is kept in harness-td-game/14.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Open;
