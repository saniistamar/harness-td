import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, MONO, base, citeStyle, labelStyle, monoStyle, plateStyle, proseStyle } from '../theme';

type Item = { state: string; surface: string; source: string; isNew?: boolean };

const items: Item[] = [
  { state: 'wave roll', surface: 'split-flap cell + banner', source: 'wave_states' },
  { state: 'program staged', surface: 'roster LIVE / STAGED / IDLE', source: 'modules' },
  { state: 'push refused', surface: 'toast with an E_ code', source: 'push response' },
  { state: 'wave lost', surface: 'inset loss flash on the field', source: 'restart count' },
  { state: 'oracle degraded', surface: 'status plate + editor badge', source: 'world.oracle_degraded' },
  { state: 'cannot-reach', surface: 'plate, no veil; reload is the remedy', source: 'terminal connectError', isNew: true },
  { state: 'transport-stale', surface: 'veil; waits on SDK auto-reconnect', source: 'retrying connectError', isNew: true },
  { state: 'hot-swap', surface: 'roster fold + the first tick', source: 'modules · tickNo' },
  { state: 'first tick', surface: 'the board clock', source: 'tickNo' },
];

const Inventory: Page = () => (
  <div style={base}>
    <Head
      kicker="15 · what the UI must show"
      title="one state, one surface"
      lede="The inventory is the deck's ledger: each state, its surface, its row. The last two connection states were missing from the old sketch."
    />
    <Spread
      frame={
        <Frame tag="the ledger · nine states">
          <div style={{ padding: '38px 22px 0' }}>
            <div style={{ display: 'flex', paddingBottom: 10, borderBottom: `1px solid ${C.ring}` }}>
              <span style={{ width: 300, ...labelStyle, fontSize: 10 }}>state</span>
              <span style={{ width: 560, ...labelStyle, fontSize: 10 }}>surface</span>
              <span style={{ ...labelStyle, fontSize: 10 }}>source</span>
            </div>
            {items.map((i) => (
              <div
                key={i.state}
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  padding: '13px 0',
                  borderBottom: `1px solid ${C.ringFaint}`,
                }}
              >
                <span style={{ width: 300, ...monoStyle, fontSize: 14, color: C.ivory }}>{i.state}</span>
                <span style={{ width: 560, ...proseStyle, fontSize: 16, color: C.muted }}>{i.surface}</span>
                <span style={{ fontFamily: MONO, fontSize: 11, color: C.muted }}>{i.source}</span>
                {i.isNew ? (
                  <span
                    style={{
                      marginLeft: 10,
                      border: `1px solid ${C.amberDim}`,
                      color: 'var(--osd-accent)',
                      fontFamily: MONO,
                      fontSize: 9,
                      letterSpacing: '0.1em',
                      padding: '2px 5px',
                    }}
                  >
                    NEW
                  </span>
                ) : null}
              </div>
            ))}
          </div>
          <div style={{ position: 'absolute', left: 22, right: 22, bottom: 16, borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
            <span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>
              one signal per state · every state has a place on the board or the field
            </span>
          </div>
        </Frame>
      }
    >
      <Margin kind="system" cite="DESIGN.md § Components · § Do's and Don'ts">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> State borders tint the ring; the veil covers the surface that
          is waiting; the toast carries the code. No state gets its own accent.
        </p>
      </Margin>
      <Margin kind="game" cite="008 R6 / R11; 006 D4 / R9">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> Cannot-reach and transport-stale are distinct because the
          SDK's retry shapes are. A transient veil over a dead socket would lie.
        </p>
      </Margin>
      <div style={{ ...monoStyle, fontSize: 11, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
        <span style={labelStyle}>new </span>the two connection states join the ledger; the rest
        were already drawn.
        <div style={{ marginTop: 4 }}>
          <span style={citeStyle}>sources: 008 R6/R11; DESIGN.md § Components</span>
        </div>
      </div>
    </Spread>
    <Footer />
  </div>
);

export default Inventory;
