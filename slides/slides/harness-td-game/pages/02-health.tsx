import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import { Meter } from '../components/Plain';
import Spread from '../components/Spread';
import { C, base, labelStyle, monoStyle } from '../theme';

const Health: Page = () => (
  <div style={base}>
    <Head
      kicker="02 · the tower"
      title="health is one number"
      lede="There is no repair rule and no bite timer. Contact removes an enemy and subtracts a fixed amount."
    />
    <Spread
      frame={
        <Frame tag="MECHANISM 02 — HEALTH BANDS">
          <div style={{ padding: '22px 28px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 24 }}>
            <Meter value={100} label="start · 100" />
            <Meter value={48} label="warn · at 50" />
            <Meter value={18} label="danger · at 25" />
            <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 14 }}>
              <div style={labelStyle}>leak damage, fixed per type</div>
              <div style={{ display: 'flex', gap: 14, marginTop: 12 }}>
                {[['chaser', '−5'], ['swarm', '−3'], ['tank', '−10'], ['shield', '−15']].map(([name, amount]) => (
                  <div key={name} style={{ flex: 1, border: `1px solid ${C.ring}`, padding: '10px 12px' }}>
                    <div style={{ ...monoStyle, fontSize: 12, color: C.muted }}>{name}</div>
                    <div style={{ fontFamily: monoStyle.fontFamily, fontSize: 24, color: 'var(--osd-accent)' }}>{amount}</div>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ flex: 1 }} />
            <div style={{ ...monoStyle, fontSize: 14, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 12 }}>
              at zero: restarts +1 · health back to 100 · field cleared ·
              the wave restarts from tick 0 · its number stays
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="rule" cite="world.rs:168-175; world.rs:847-859">
        <Claim kind="settled" />
        Movement ends when an enemy reaches the tower. The enemy is removed; its archetype's leak
        value is subtracted from the world's health.
      </Margin>
      <Margin kind="source" cite="world.rs:862-877; sim_tests.rs:249-296">
        <Claim kind="settled" />
        Retry is a state reset: resources, modules and programs survive; the field, wave timer,
        wave kills and elite quota reset. The wave number stays.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Health;
