import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import { ModuleMark } from '../components/Board';
import Spread from '../components/Spread';
import type { ModuleState } from '../components/Pie';
import { C, MONO, base, labelStyle, monoStyle } from '../theme';

const MODULE_STATES: Array<[string, string, ModuleState]> = [
  ['guard', 'LIVE', 'live'],
  ['sentry', 'STAGED', 'staged'],
  ['spinner', 'REFUSED', 'refused'],
  ['—', 'IDLE', 'empty'],
];

const AUTHOR_STATES = [
  ['load refused', 'E_* code and measured size on the row'],
  ['load accepted', 'module named on the row · swap consequence'],
] as const;

const CONNECTIONS = [
  ['—', 'no world yet'],
  ['stale', 'retrying · veil'],
  ['cannot-reach', 'reload'],
  ['degraded', 'oracle fallback'],
  ['dead', 'a process died'],
] as const;

const States: Page = () => (
  <div style={base}>
    <Head
      kicker="07 · inspection states"
      title="every state has a word"
      lede="The roster and the board name what is live, what is staged, what failed. Agent words are posted on purpose; they are never derived from that roster."
    />
    <Spread
      frame={
        <Frame tag="SCREEN 04 — INSPECTION AND STATUS">
          <div style={{ padding: '22px 28px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', gap: 16 }}>
              <div style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.surface, padding: 16 }}>
                <div style={labelStyle}>module roster</div>
                {MODULE_STATES.map(([name, state, mark]) => (
                  <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 9, fontFamily: MONO, fontSize: 13, color: C.muted, marginTop: 8 }}>
                    <ModuleMark state={mark} size={11} />
                    <span style={{ flex: 1 }}>{name}</span>
                    <span>{state}</span>
                  </div>
                ))}
                <div style={{ ...monoStyle, fontSize: 10.5, color: C.muted, marginTop: 12, borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
                  shape carries state · no roster row changes hue
                </div>
              </div>
              <div style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.surface, padding: 16 }}>
                <div style={labelStyle}><Claim kind="proposed" />journal states</div>
                {AUTHOR_STATES.map(([name, note]) => (
                  <div key={name} style={{ display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 13, color: C.muted, marginTop: 8 }}>
                    <span style={{ color: name === 'load refused' ? C.danger : 'var(--osd-accent)' }}>{name}</span>
                    <span>{note}</span>
                  </div>
                ))}
                <div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 12 }}>
                  <Claim kind="proposed" />agent prose is posted through post_journal, never inferred here
                </div>
              </div>
            </div>
            <div style={labelStyle}>connection and fallback</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10 }}>
              {CONNECTIONS.map(([name, note]) => (
                <div key={name} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
                  <div style={{ fontFamily: MONO, fontSize: 15, color: 'var(--osd-accent)' }}>{name}</div>
                  <div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 5 }}>{note}</div>
                </div>
              ))}
            </div>
            <div style={{ flex: 1 }} />
            <div style={{ ...monoStyle, fontSize: 13, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 12 }}>
              <Claim kind="proposed" />the warm outline is the skin; the roster words are unchanged
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="screen" cite="DESIGN.md § Components; harness-td-pie · this spread">
        <Claim kind="proposed" />
        Roster and journal states are read-only plates; no button writes to the world.
      </Margin>
      <Margin kind="rule" cite="harness-td-game/12; 008 R6, R11, D7">
        <Claim kind="settled" />
        Stale retries on its own; cannot-reach needs a reload. Degradation is world state and clears
        only on a jev answer.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default States;
