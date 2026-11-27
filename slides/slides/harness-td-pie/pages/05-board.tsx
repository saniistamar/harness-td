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
      title="the board is a clock face"
      lede="The tower at the centre; arrivals and leaks sit on the marks; the stopwatch is the only time read. The slot marks say when a spawn can happen, never what. Nothing on it writes to the world."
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
              <span>budget · 60 · slots 3/5 · cooldown 2 s (sketch)</span>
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
                  budget="60"
                  slots="3/5"
                  cooldown={2}
                  clock="05:36"
                  refilling={1}
                  integrity="82"
                  credits="76"
                  budgetLeft="36"
                  energy="18/24"
                  modules="2/5"
                  kills="41"
                  highest="05"
                  restarts="1"
                  author={{ lastLoad: 'sentry', slot: 's02' }}
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
              <span style={{ ...monoStyle, fontSize: 12, color: C.muted }}>
                <Claim kind="proposed" />filled live · hollow refilling · accent-border ready · no countdown ring, no reason readout
              </span>
              <span style={labelStyle}>read only · one signal colour</span>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="screen" cite="harness-td-pie · this spread">
        <Claim kind="proposed" />
        Stage plus fixed board column: stopwatch, slot refill marks, the budget readout, seven counters,
        the module roster by shape and an author rail. No gate, no controls, no reason rail.
      </Margin>
      <Margin kind="rule" cite="harness-td/019 R30; harness-td/019 R56">
        <Claim kind="settled" />
        The board’s idea is a clock face: the tower at the centre, arrivals and leaks on the marks, the
        stopwatch the only time read. The plan’s boundary is private, so the slot marks own the timing —
        they say when, never what.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default BoardScreen;
