import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, monoStyle } from '../theme';

const RULES = [
  ['CONTACT', 'the enemy is removed · a fixed number leaves health'],
  ['ZERO', 'health refills to 100 · the wave restarts from tick 0'],
  ['LOAD', 'a valid program applies at the next tick'],
  ['ROLL', 'hidden chain · result announced before the first spawn'],
] as const;

const Rules: Page = () => (
  <div style={base}>
    <Head
      kicker="08 · the rules card"
      title="four rules, in the skin"
      lede="Short enough to read from a distance. Every statement here is a rule that ships; the drawing is the only proposal."
    />
    <Spread
      frame={
        <Frame tag="LANGUAGE 04 — RULE PLATES">
          <div style={{ padding: '24px 28px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 18 }}>
            {RULES.map(([name, text], i) => (
              <div key={name} style={{ display: 'grid', gridTemplateColumns: '160px 1fr', gap: 18, alignItems: 'center', borderTop: i === 0 ? undefined : `1px solid ${C.ring}`, padding: '19px 0' }}>
                <span style={{ fontFamily: MONO, fontSize: 17, letterSpacing: '0.12em', color: 'var(--osd-accent)' }}>{name}</span>
                <span style={{ display: 'flex', alignItems: 'baseline' }}>
                  <Claim kind="settled" />
                  <span style={{ fontFamily: DISPLAY, fontSize: 30, fontWeight: 600 }}>{text}</span>
                </span>
              </div>
            ))}
            <div style={{ flex: 1 }} />
            <div style={{ ...monoStyle, fontSize: 12, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 11 }}>
              <Claim kind="proposed" />the load comes from the steered agent, not from this screen
            </div>
            <div style={{ ...monoStyle, fontSize: 13, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 12 }}>
              mechanics in detail: harness-td-game · this deck says only what the screen must show
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="screen" cite="harness-td-pie · this spread">
        <Claim kind="proposed" />
        The rule plates use the warm palette and the display face. They are copy, not a new system.
      </Margin>
      <Margin kind="rule" cite="world.rs:847-877; reducers.rs:692-735; world.rs:255-303">
        <Claim kind="settled" />
        Contact, retry, load and roll are the four rules a spectator needs. All are stated in full in
        the game sketchbook.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Rules;
