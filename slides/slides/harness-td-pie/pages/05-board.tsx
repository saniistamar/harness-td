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
      lede="The first screen is a live arena beside a fixed board. The wave lane replaces the timer: budget, slots and the next squad. Nothing on it writes to the world."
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
              <span>wave · 05</span>
              <span>budget · 48 · slots 2/4 · every 5 s</span>
              <span style={{ color: 'var(--osd-accent)' }}>last load · sentry</span>
              <span style={{ color: 'var(--osd-accent)' }}>read-only</span>
            </div>
            <div style={{ display: 'flex', gap: 14, flex: 1, minHeight: 0 }}>
              <div style={{ flex: 1, minWidth: 0, height: '100%' }}>
                <Pie
                  integrity={82}
                  modules={[{ state: 'live' }, { state: 'staged', angle: -30 }, { state: 'empty', angle: 30 }, { state: 'empty', angle: 90 }]}
                  approach={{ bearing: 158, gap: 0.9 }}
                  enemies={[
                    { kind: 'triangle', angle: 202, radius: 215 },
                    { kind: 'fork', angle: 318, radius: 200 },
                    { kind: 'ring', angle: 84, radius: 235 },
                  ]}
                />
              </div>
              <div style={{ width: 348, height: '100%' }}>
                <Board
                  wave="05"
                  budget="48"
                  slots="2/4"
                  cadence={5}
                  integrity="82"
                  credits="76"
                  income="34"
                  energy="18/24"
                  modules="2/4"
                  kills="41"
                  highest="05"
                  restarts="1"
                  author={{ lastLoad: 'sentry', slot: 's02' }}
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
              <span style={{ ...monoStyle, fontSize: 12, color: C.muted }}>
                <Claim kind="proposed" />centre drawn as a pie · squares: filled live · hollow staged · dashed refused · the approach tick is a live enemy, not the next squad
              </span>
              <span style={labelStyle}>read only · one signal colour</span>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="screen" cite="harness-td-pie · this spread">
        <Claim kind="proposed" />
        Stage plus fixed board column: wave lane, eight counters, the module roster by shape and an
        author rail. No gate, no controls.
      </Margin>
      <Margin kind="rule" cite="PRODUCT.md § Users; harness-td/014 D1">
        <Claim kind="settled" />
        Spectating needs no interaction. Enemies move from the spawn ring toward the tower; the board
        reports the live world at 20 Hz. The next squad stays hidden until it spawns.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default BoardScreen;
