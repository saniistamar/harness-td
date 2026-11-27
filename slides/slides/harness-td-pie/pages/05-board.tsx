import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Board from '../components/Board';
import Pie from '../components/Pie';
import Spread from '../components/Spread';
import { C, base, labelStyle, monoStyle } from '../theme';

const BoardScreen: Page = () => (
  <div style={base}>
    <Head
      kicker="04 · the spectate screen"
      title="the board, warmed"
      lede="The first screen is still a live arena beside a fixed board. The words are the game's words; the palette is the skin."
    />
    <Spread
      frame={
        <Frame tag="SCREEN 01 — SPECTATE">
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: 16, gap: 12, boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', gap: 16, flex: 1, minHeight: 0 }}>
              <div style={{ flex: 1, minWidth: 0, height: '100%' }}>
                <Pie
                  integrity={100}
                  enemies={[
                    { kind: 'fork', angle: 202, radius: 215 },
                    { kind: 'fork', angle: 318, radius: 200 },
                    { kind: 'triangle', angle: 84, radius: 235 },
                  ]}
                />
              </div>
              <div style={{ width: 336, height: '100%' }}>
                <Board wave="01" clock="00:07" elapsed={1} integrity="100" resource="30" kills="0" />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
              <span style={{ ...monoStyle, fontSize: 12, color: C.muted }}>
                <Claim kind="proposed" />centre drawn as a pie · spawn ring unchanged
              </span>
              <span style={labelStyle}>one signal colour</span>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="screen" cite="DESIGN.md § Layout; § Components">
        Stage plus fixed board column; wave, clock, twelve-tick graticule, counters, status and one
        gate. The row order is the incumbent's.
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
