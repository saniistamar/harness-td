import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const Box = ({ tag, title, note }: { tag: string; title: string; note: string }) => (
  <div style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.surface, padding: 16, minWidth: 0 }}>
    <div style={{ fontFamily: MONO, fontSize: 11, letterSpacing: '0.14em', color: C.muted }}>{tag}</div>
    <div style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: 600, marginTop: 6 }}>{title}</div>
    <div style={{ ...monoStyle, fontSize: 13, color: C.muted, marginTop: 8 }}>{note}</div>
  </div>
);

const Rolls: Page = () => (
  <div style={base}>
    <Head
      kicker="08 · hidden state"
      title="the roll is hidden, the result is announced"
      lede="A keyed chain advances every tick. Boundary rolls are published before the first spawn; a program cannot read the chain directly."
    />
    <Spread
      frame={
        <Frame tag="MECHANISM 08 — THE CHAIN AND THE CONSULT">
          <div style={{ padding: '24px 28px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'stretch' }}>
              <Box tag="CHAIN" title="ChaCha12" note="keyed forward chain · advances each tick" />
              <span style={{ fontFamily: MONO, fontSize: 22, color: C.muted, alignSelf: 'center' }}>→</span>
              <Box tag="BOUNDARY" title="four rolls" note="jitter · event · mix edges · elite" />
              <span style={{ fontFamily: MONO, fontSize: 22, color: C.muted, alignSelf: 'center' }}>→</span>
              <Box tag="PUBLIC" title="wave row" note="announced before first spawn" />
            </div>
            <div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 24, paddingTop: 16 }}>
              <div style={labelStyle}>the oracle consult</div>
              <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
                {[
                  ['ASK', '40-tick consult'],
                  ['WAIT', '200-tick timeout · 10 s'],
                  ['FALLBACK', 'draw from hidden stream'],
                  ['CLEAR', 'only a jev answer'],
                ].map(([tag, note]) => (
                  <div key={tag} style={{ flex: 1, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
                    <div style={{ fontFamily: MONO, fontSize: 12, color: 'var(--osd-accent)' }}>{tag}</div>
                    <div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 5 }}>{note}</div>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ flex: 1 }} />
            <div style={{ ...monoStyle, fontSize: 13, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 12 }}>
              any fallback sets oracle_degraded · the board chip and editor badge show it
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="rule" cite="006 D1, D2, D3; world.rs:255-303">
        <Claim kind="settled" />
        The chain is forward-only and keyed. Boundary rolls are fixed at the wave edge; spawn stats
        are frozen on the spawn row.
      </Margin>
      <Margin kind="source" cite="006 D4; docs/architecture.md § oracle; 008 D7">
        <Claim kind="settled" />
        The module makes no external calls. The server alone executes the consult; degradation is
        world state, visible on the board and in the editor.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Rolls;
