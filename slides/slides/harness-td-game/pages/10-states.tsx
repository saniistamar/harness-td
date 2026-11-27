import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, monoStyle } from '../theme';

const STATES = [
  ['—', 'no world yet', 'every cell renders a dash until a world row exists'],
  ['stale', 'transport is late', 'no world row for 3 s · veil · SDK reconnects on its own'],
  ['cannot-reach', 'line is gone', 'terminal error or disconnect without retry args · reload'],
  ['degraded', 'oracle fell back', 'a consult timed out · only a jev answer clears it'],
  ['dead', 'a process died', 'the shell names it on the plate · no orphan timers'],
] as const;

const States: Page = () => (
  <div style={base}>
    <Head
      kicker="10 · the abnormal states"
      title="the honest states"
      lede="The board has words for a missing world, a late line, an unreachable line and a fallback. They are distinct on purpose."
    />
    <Spread
      frame={
        <Frame tag="MECHANISM 10 — STATE VOCABULARY">
          <div style={{ padding: '22px 26px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
            {STATES.map(([name, title, note], i) => (
              <div key={name} style={{ display: 'grid', gridTemplateColumns: '150px 1fr 1.5fr', gap: 14, alignItems: 'center', padding: '21px 0', borderTop: i === 0 ? undefined : `1px solid ${C.ring}` }}>
                <span style={{ fontFamily: MONO, fontSize: 17, color: 'var(--osd-accent)' }}>{name}</span>
                <span style={{ fontFamily: DISPLAY, fontSize: 25, fontWeight: 600 }}>{title}</span>
                <span style={{ ...monoStyle, fontSize: 14, color: C.muted }}>{note}</span>
              </div>
            ))}
            <div style={{ flex: 1 }} />
            <div style={{ ...monoStyle, fontSize: 13, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 12 }}>
              a burst that changes restarts drops gone events silently · failed bursts roll back
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="rule" cite="008 R6, R11, D7; htd-web/src/views/board.ts:32-127">
        <Claim kind="settled" />
        Cannot-reach and stale are different failures with different remedies. The veil appears only
        while a retry is in flight.
      </Margin>
      <Margin kind="source" cite="htd-web/src/game/handlers.ts:1-23; 006 R9">
        <Claim kind="settled" />
        Handlers catch defects, roll back a burst and count it. A process reports one death and stops;
        nothing outlives its owner.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default States;
