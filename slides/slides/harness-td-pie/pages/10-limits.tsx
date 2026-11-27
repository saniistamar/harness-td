import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, monoStyle } from '../theme';

const ROWS = [
  ['enemies deal damage over time', 'contact removes the enemy · fixed −5 / −3 / −10 / −15'],
  ['you repair the tower', 'no repair · at zero, health refills and the wave restarts from tick 0'],
  ['enemies damage modules', 'enemies never target modules'],
  ['the world runs while away', 'the world freezes · no offline progress'],
  ['buy upgrades', 'no upgrades, no unlocks, no abilities'],
  ['you rewrite programs in the browser', 'the browser reads · the agent writes through the public API'],
] as const;

const Limits: Page = () => (
  <div style={base}>
    <Head
      kicker="09 · the limits"
      title="what this skin does not say"
      lede="Six readings the drawing must not invite. The struck line is the temptation; the amber line is the rule."
    />
    <Spread
      frame={
        <Frame tag="LANGUAGE 05 — STRUCK THROUGH">
          <div style={{ padding: '22px 26px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
            {ROWS.map(([claim, truth], i) => (
              <div key={claim} style={{ display: 'grid', gridTemplateColumns: '1fr 40px 1.25fr', gap: 10, alignItems: 'center', padding: '19px 0', borderTop: i === 0 ? undefined : `1px solid ${C.ring}` }}>
                <span style={{ fontFamily: DISPLAY, fontSize: 25, color: C.muted, textDecoration: 'line-through' }}>{claim}</span>
                <span style={{ fontFamily: MONO, fontSize: 18, color: C.danger }}>×</span>
                <span style={{ display: 'flex', alignItems: 'baseline', ...monoStyle, fontSize: 14, color: 'var(--osd-accent)' }}>
                  <Claim kind={i === 5 ? 'proposed' : 'settled'} />{truth}
                </span>
              </div>
            ))}
            <div style={{ flex: 1 }} />
            <div style={{ ...monoStyle, fontSize: 13, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 12 }}>
              a skin that tells the truth about the engine beats one that invents a ruleset
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="screen" cite="harness-td-pie · this spread">
        <Claim kind="proposed" />
        The crimped edge suggests loss; it must never suggest a bite timer, a repair or a second life.
      </Margin>
      <Margin kind="rule" cite="harness-td-game/13; docs/architecture.md § The debts">
        <Claim kind="settled" />
        These are stood-out decisions in the game, not pending features. The skin must not hint they
        are coming.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Limits;
