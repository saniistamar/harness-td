import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import { Field } from '../components/Plain';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const COSTS = [
  ['1st', '10'],
  ['2nd', '20'],
  ['3rd', '40'],
  ['4th', '80'],
] as const;

const Modules: Page = () => (
  <div style={base}>
    <Head
      kicker="05 · the modules"
      title="four slots around the tower"
      lede="A module is a square on the field with a program inside. Placement costs double; the cap is four."
    />
    <Spread
      frame={
        <Frame tag="MECHANISM 05 — FIELD RULES">
          <div style={{ display: 'flex', gap: 16, height: '100%', padding: 18, boxSizing: 'border-box' }}>
            <div style={{ width: 400, minWidth: 0 }}>
              <Field enemies={2} modules={4} />
            </div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={labelStyle}>placement cost by count</div>
              <div style={{ display: 'flex', gap: 10 }}>
                {COSTS.map(([n, cost]) => (
                  <div key={n} style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.surface, padding: '12px 14px' }}>
                    <div style={{ ...monoStyle, fontSize: 12, color: C.muted }}>{n}</div>
                    <div style={{ fontFamily: DISPLAY, fontSize: 30, fontWeight: 600, color: 'var(--osd-accent)' }}>{cost}</div>
                  </div>
                ))}
              </div>
              <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 12 }}>
                <div style={labelStyle}>geometry</div>
                <div style={{ ...monoStyle, fontSize: 14, color: C.muted, marginTop: 8 }}>
                  arena radius 800 · module placement radius 400 · tower keepout 40 · pad 40
                </div>
              </div>
              <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 12 }}>
                <div style={labelStyle}>move and remove</div>
                <div style={{ ...monoStyle, fontSize: 14, color: C.muted, marginTop: 8 }}>
                  move cost 1 + floor((wave − 1) / 3), floored at held credits · removal free, no refund
                </div>
              </div>
              <div style={{ flex: 1 }} />
              <div style={{ ...monoStyle, fontSize: 13, color: C.muted }}>
                refusals: E_FIELD · E_MODULE_CAP · E_TOWER · E_POOR
              </div>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="rule" cite="world.rs:61-84; reducers.rs:186-216">
        <Claim kind="settled" />
        A placement spends credits from the wallet. The cost is 10 × 2^modules_present; the fifth
        placement is refused by the server, not by the client.
      </Margin>
      <Margin kind="source" cite="geom.rs:5-45; reducers.rs:218-230">
        <Claim kind="settled" />
        Keepout and arena clamps are geometric. A refused push leaves the old program running; a
        removal deletes the row and its derived motion rows.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Modules;
