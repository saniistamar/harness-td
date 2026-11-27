import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const MODULE_STATES = [
  ['guard', 'LIVE', C.sage],
  ['sentry', 'STAGED', 'var(--osd-accent)'],
  ['—', 'IDLE', C.muted],
] as const;

const CONNECTIONS = [
  ['—', 'no world yet'],
  ['stale', 'retrying · veil'],
  ['cannot-reach', 'reload'],
  ['degraded', 'oracle fallback'],
] as const;

const States: Page = () => (
  <div style={base}>
    <Head
      kicker="06 · gate and states"
      title="every state has a word"
      lede="The gate opens the editor. The roster and the board name what is live, what is staged, and what has failed."
    />
    <Spread
      frame={
        <Frame tag="SCREEN 03 — GATE AND STATUS">
          <div style={{ padding: '22px 28px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', gap: 16 }}>
              <div style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.surface, padding: 16 }}>
                <div style={labelStyle}>the gate</div>
                <div style={{ fontFamily: DISPLAY, fontSize: 30, fontWeight: 600, marginTop: 8, color: 'var(--osd-accent)' }}>
                  open editor
                </div>
                <div style={{ ...monoStyle, fontSize: 13, color: C.muted, marginTop: 8 }}>
                  one button · two seats · aria-expanded
                </div>
              </div>
              <div style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.surface, padding: 16 }}>
                <div style={labelStyle}>module roster</div>
                {MODULE_STATES.map(([name, state, color]) => (
                  <div key={name} style={{ display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 13, color: color as string, marginTop: 8 }}>
                    <span>{name}</span><span>{state}</span>
                  </div>
                ))}
              </div>
            </div>
            <div style={labelStyle}>connection and fallback</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
              {CONNECTIONS.map(([name, note]) => (
                <div key={name} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
                  <div style={{ fontFamily: MONO, fontSize: 15, color: 'var(--osd-accent)' }}>{name}</div>
                  <div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 5 }}>{note}</div>
                </div>
              ))}
            </div>
            <div style={{ flex: 1 }} />
            <div style={{ ...monoStyle, fontSize: 13, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 12 }}>
              <Claim kind="proposed" />the warm outline is the skin; the state words are unchanged
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="screen" cite="DESIGN.md § Components; views/gate.ts:1-21">
        One amber gate builder sits in the board and in the workspace strip. It is a mode toggle;
        no auth mechanism is decided.
      </Margin>
      <Margin kind="rule" cite="008 R6, R11, D7; harness-td-game/10">
        <Claim kind="settled" />
        Stale retries on its own; cannot-reach needs a reload. Degradation is world state and clears
        only on a jev answer.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default States;
