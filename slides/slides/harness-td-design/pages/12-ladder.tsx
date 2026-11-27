import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, citeStyle, labelStyle, monoStyle, plateStyle, proseStyle } from '../theme';

const rungs = [
  { n: 1, cost: 10 },
  { n: 2, cost: 20 },
  { n: 3, cost: 40 },
  { n: 4, cost: 80 },
];

const Ladder: Page = () => (
  <div style={base}>
    <Head
      kicker="12 · the ladder"
      title="four rungs, then programs"
      lede="Placement cost doubles; the cap is four modules, all bought by about wave four. Past the cap, programs are the progression."
    />
    <Spread
      frame={
        <Frame tag="the economy · shape, not numbers">
          <div style={{ display: 'flex', gap: 18, padding: '40px 24px 0' }}>
            <div style={{ width: 520 }}>
              <div style={{ ...labelStyle, fontSize: 12 }}>the rungs — pinned costs</div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 22, height: 300, marginTop: 16, borderBottom: `1px solid ${C.ring}` }}>
                {rungs.map((r) => (
                  <div key={r.n} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 90 }}>
                    <div style={{ fontFamily: MONO, fontSize: 12, color: C.muted }}>{r.cost}</div>
                    <div
                      style={{
                        width: 62,
                        height: r.cost * 2.8,
                        background: r.n === 4 ? 'var(--osd-accent)' : C.surface,
                        border: `1px solid ${r.n === 4 ? C.amberDim : C.ring}`,
                        marginTop: 6,
                        boxSizing: 'border-box',
                      }}
                    />
                    <div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 8 }}>rung {r.n}</div>
                  </div>
                ))}
              </div>
              <div style={{ ...proseStyle, fontSize: 15, color: C.muted, marginTop: 12 }}>
                Boot resource 30 covers two wave-1 placements. The step is 10 · 2<sup>n</sup>,
                pinned in the module.
              </div>
            </div>

            <div style={{ flex: 1 }}>
              <div style={{ ...labelStyle, fontSize: 12 }}>the shape — values blank</div>
              <svg width={560} height={330} viewBox="0 0 560 330" style={{ marginTop: 10 }}>
                <line x1={40} y1={280} x2={540} y2={280} stroke={C.ring} />
                <line x1={40} y1={20} x2={40} y2={280} stroke={C.ring} />
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <g key={i}>
                    <line x1={40 + i * 90} y1={280} x2={40 + i * 90} y2={286} stroke={C.ring} />
                    <text x={40 + i * 90} y={302} fill={C.muted} fontFamily={MONO} fontSize={13} textAnchor="middle">
                      {i * 2}
                    </text>
                  </g>
                ))}
                <text x={540} y={320} fill={C.muted} fontFamily={MONO} fontSize={13} textAnchor="end">
                  wave
                </text>
                <path
                  d="M 40 250 L 130 238 L 220 214 L 310 176 L 400 120 L 470 78"
                  fill="none"
                  stroke={C.ivory}
                  strokeDasharray="5 5"
                  strokeWidth={1.5}
                />
                <path
                  d="M 40 262 L 130 262 L 130 246 L 220 246 L 220 222 L 310 222 L 310 186"
                  fill="none"
                  stroke={C.amberDeep}
                  strokeWidth={1.5}
                />
                <line x1={220} y1={20} x2={220} y2={280} stroke={C.amberDim} strokeDasharray="3 4" />
                <text x={228} y={34} fill="var(--osd-accent)" fontFamily={MONO} fontSize={13}>
                  cap · wave ~4
                </text>
                <text x={470} y={64} fill={C.muted} fontFamily={MONO} fontSize={13}>income</text>
                <text x={330} y={208} fill={C.muted} fontFamily={MONO} fontSize={13}>cost step</text>
              </svg>
              <div style={{ ...proseStyle, fontSize: 15, color: C.muted }}>
                Income and the move charge are drawn as shapes only. The panel owns every number
                that is not pinned.
              </div>
            </div>
          </div>
          <div style={{ position: 'absolute', left: 24, right: 24, bottom: 74, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
            <div style={{ ...labelStyle, fontSize: 10 }}>the first session</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 6 }}>
              <span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>0:00</span>
              <span style={{ flex: 1, borderTop: `1px dashed ${C.ring}` }} />
              <span style={{ ...monoStyle, fontSize: 10, color: 'var(--osd-accent)' }}>≈4:00 · the cap</span>
              <span style={{ flex: 1, borderTop: `1px dashed ${C.ring}` }} />
              <span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>10:00</span>
            </div>
            <div style={{ ...proseStyle, fontSize: 13, color: C.muted, marginTop: 6 }}>
              four waves, four rungs; after the cap the only progression is the program library.
            </div>
          </div>
          <div style={{ position: 'absolute', left: 24, right: 24, bottom: 18, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ ...monoStyle, fontSize: 11, color: C.muted }}>
                past the cap, the only sink is the move charge: 1 + floor((wave − 1) / 3)
              </span>
              <span style={citeStyle}>world.rs MODULE_CAP/place_cost/move_cost; 008 Current state</span>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="system" cite="DESIGN.md § Components · § Do's and Don'ts">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> The chart is plain ivory; amber marks the cap. Numbers are
          tabular; nothing glows, nothing floats.
        </p>
      </Margin>
      <Margin kind="game" cite="008 Current state; 006 Current state">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> Four rungs, all bought by about wave four. After that the
          ladder is programs, not purchases.
        </p>
        <p style={{ margin: '8px 0 0' }}>
          <Claim kind="question" /> Is four rungs an honest first-session ladder, or does the
          game end its growth before minute ten?
        </p>
      </Margin>
      <div style={{ ...monoStyle, fontSize: 11, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
        <span style={labelStyle}>demo data </span>the axes carry no values on purpose; the pinned
        costs are labeled.
      </div>
    </Spread>
    <Footer />
  </div>
);

export default Ladder;
