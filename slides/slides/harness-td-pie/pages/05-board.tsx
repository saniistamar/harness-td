import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Board from '../components/Board';
import Pie from '../components/Pie';
import Spread from '../components/Spread';
import { C, MONO, base, labelStyle, monoStyle } from '../theme';

const BoardScreen: Page = () => (
  <div style={base}>
    <Head
      kicker="04 · the spectate screen"
      title="the board, warmed"
      lede="The first screen is still a live arena beside a fixed board. The words are the board's words; the palette is the skin. Nothing on it writes to the world."
    />
    <Spread
      frame={
        <Frame tag="SCREEN 01 — SPECTATE">
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: 16, gap: 10, boxSizing: 'border-box' }}>
            <div
              style={{
                border: `1px solid ${C.ring}`,
                background: C.surface,
                padding: '6px 12px',
                display: 'flex',
                justifyContent: 'space-between',
                gap: 12,
                fontFamily: MONO,
                fontSize: 10,
                color: C.muted,
              }}
            >
              <span>world · harness-td</span>
              <span>wave · 01</span>
              <span>clock · t 0140 · 00:07</span>
              <span style={{ color: 'var(--osd-accent)' }}>read-only</span>
            </div>
            <div style={{ display: 'flex', gap: 14, flex: 1, minHeight: 0 }}>
              <div style={{ flex: 1, minWidth: 0, height: '100%' }}>
                <Pie
                  integrity={100}
                  modules={[{ state: 'live' }, { state: 'staged', angle: -30 }, { state: 'empty', angle: 30 }, { state: 'empty', angle: 90 }]}
                  approach={{ bearing: 158, gap: 0.9 }}
                  enemies={[
                    { kind: 'fork', angle: 202, radius: 215 },
                    { kind: 'fork', angle: 318, radius: 200 },
                    { kind: 'triangle', angle: 84, radius: 235 },
                  ]}
                />
              </div>
              <div style={{ width: 348, height: '100%' }}>
                <Board
                  wave="01"
                  clock="00:07"
                  elapsed={1}
                  integrity="100"
                  resource="30"
                  income="18"
                  kills="0"
                  highest="01"
                  restarts="0"
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
              <span style={{ ...monoStyle, fontSize: 12, color: C.muted }}>
                <Claim kind="proposed" />centre drawn as a pie · squares: filled live · hollow staged · dashed refused
              </span>
              <span style={labelStyle}>read only · one signal colour</span>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="screen" cite="harness-td-pie · this spread">
        <Claim kind="proposed" />
        Stage plus fixed board column: world, wave, clock and a read-only strip; then the six counters,
        the module roster by shape and an author rail. No gate, no controls.
      </Margin>
      <Margin kind="rule" cite="PRODUCT.md § Users; harness-td-game/03">
        <Claim kind="settled" />
        Spectating needs no interaction. Enemies move from the spawn ring toward the tower; the
        board reports the live world at 20 Hz.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default BoardScreen;
