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
  ['the world keeps running while away', 'the world freezes · no offline progress'],
  ['buy upgrades', 'no upgrades, no unlocks, no abilities'],
] as const;

const Limits: Page = () => (
  <div style={base}>
    <Head
      kicker="13 · the limits"
      title="what the game does not do"
      lede="Rules that were considered and stood out. The sketch must not promise them as pending features."
    />
    <Spread
      frame={
        <Frame tag="MECHANISM 13 — STOOD OUT">
          <div style={{ padding: '22px 26px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
            {ROWS.map(([claim, truth], i) => (
              <div key={claim} style={{ display: 'grid', gridTemplateColumns: '1fr 40px 1.25fr', gap: 10, alignItems: 'center', padding: '26px 0', borderTop: i === 0 ? undefined : `1px solid ${C.ring}` }}>
                <span style={{ fontFamily: DISPLAY, fontSize: 25, color: C.muted, textDecoration: 'line-through' }}>{claim}</span>
                <span style={{ fontFamily: MONO, fontSize: 18, color: C.danger }}>×</span>
                <span style={{ display: 'flex', alignItems: 'baseline', ...monoStyle, fontSize: 14, color: 'var(--osd-accent)' }}>
                  <Claim kind="settled" />{truth}
                </span>
              </div>
            ))}
          </div>
        </Frame>
      }
    >
      <Margin kind="rule" cite="world.rs:847-877; world.rs:851-855">
        <Claim kind="settled" />
        Leaks are instantaneous subtractions. Enemies home toward the centre and never attack a
        module. Zero health is a retry, not a finished tower.
      </Margin>
      <Margin kind="source" cite="docs/architecture.md § The debts; harness-td-game · this spread">
        <Claim kind="settled" />
        No keepout-camping rebalance, no owner keys, no recompile cache, no terminal client, no
        agent runtime inside the game.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Limits;
