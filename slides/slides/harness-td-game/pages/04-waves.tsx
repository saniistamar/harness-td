import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import { Field } from '../components/Plain';
import Spread from '../components/Spread';
import { C, base, labelStyle, monoStyle } from '../theme';

const Waves: Page = () => (
  <div style={base}>
    <Head
      kicker="04 · the wave"
      title="sixty seconds on the clock"
      lede="A wave ends when the timer ends, not when the field clears. Spawn rate ×1.30 and HP ×1.30 per wave; interval ÷1.30, floor 2 ticks."
    />
    <Spread
      frame={
        <Frame tag="MECHANISM 04 — SPAWN AND CLOCK">
          <div style={{ display: 'flex', gap: 16, height: '100%', padding: 18, boxSizing: 'border-box' }}>
            <div style={{ width: 420, minWidth: 0 }}>
              <Field enemies={5} modules={2} />
            </div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <div style={labelStyle}>1200 ticks · 20 Hz · 12 marks</div>
                <div style={{ display: 'flex', gap: 5, marginTop: 10 }}>
                  {Array.from({ length: 12 }, (_, i) => (
                    <span key={i} style={{ flex: 1, height: 26, background: i < 7 ? 'var(--osd-accent)' : i < 10 ? C.amberDim : C.ringFaint }} />
                  ))}
                </div>
                <div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 7 }}>
                  wave step: spawn rate ×1.30 · interval ÷1.30 · floor 2 ticks
                </div>
              </div>
              <div>
                <div style={labelStyle}>boundary roll, before the first spawn</div>
                <div style={{ ...monoStyle, fontSize: 14, color: C.muted, marginTop: 8 }}>
                  pacing jitter ×0.85–1.15 · one event in about three waves · mix edges ±0.1 · elite flag
                </div>
              </div>
              <div>
                <div style={labelStyle}>modifiers and elites · separate multipliers, on top of the wave step</div>
                <div style={{ ...monoStyle, fontSize: 14, color: C.muted, marginTop: 8 }}>
                  surge interval ×1.6 · armored HP ×1.4 · swarm speed ×1.3 · elites from wave 6
                </div>
              </div>
              <div style={{ flex: 1 }} />
              <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 12, ...monoStyle, fontSize: 13, color: C.muted }}>
                1/2: chaser · 3/4: + swarm · 5/6/7: + tank · 8+: + shield
              </div>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="rule" cite="world.rs:21-37; world.rs:836-849">
        <Claim kind="settled" />
        The clock advances on ticks. Clearing the field early does not shorten a wave; a pause gap
        over five seconds gives the resumed wave a fresh full window.
      </Margin>
      <Margin kind="source" cite="world.rs:255-303; 006 D1, D2">
        <Claim kind="settled" />
        Pacing rolls come from a keyed forward chain advanced every tick. Stats are fixed at spawn;
        the roll is published on the wave row before the first enemy appears.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Waves;
