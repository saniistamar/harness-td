import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const PAYOUTS = [
  ['chaser', '1', '1', '2', '3', '4'],
  ['swarm', '1', '1', '2', '3', '4'],
  ['tank', '3', '3', '6', '9', '12'],
  ['shield', '2', '2', '4', '6', '8'],
] as const;

const Economy: Page = () => (
  <div style={base}>
    <Head
      kicker="09 · the economy"
      title="credits come from kills"
      lede="The wallet pays for placement and moves. Boot starts at 30 credits — enough for two modules."
    />
    <Spread
      frame={
        <Frame tag="MECHANISM 09 — PAYOUT AND SPEND">
          <div style={{ padding: '24px 26px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
            <div style={labelStyle}>payout by wave · value × (1 + floor((wave − 1) / 2))</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1.4fr repeat(5, 1fr)', gap: 8, marginTop: 12 }}>
              <span />
              {['w1', 'w2', 'w3', 'w5', 'w7'].map((w) => (
                <span key={w} style={{ fontFamily: MONO, fontSize: 12, color: C.muted, textAlign: 'center' }}>{w}</span>
              ))}
              {PAYOUTS.map((row) => (
                <div key={row[0]} style={{ display: 'contents' }}>
                  <span style={{ fontFamily: DISPLAY, fontSize: 21, alignSelf: 'center' }}>{row[0]}</span>
                  {row.slice(1).map((v, i) => (
                    <span key={i} style={{ fontFamily: MONO, fontSize: 18, color: 'var(--osd-accent)', textAlign: 'center', borderTop: `1px solid ${C.ring}`, padding: '9px 0' }}>{v}</span>
                  ))}
                </div>
              ))}
            </div>
            <div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 20, paddingTop: 14 }}>
              <div style={labelStyle}>spend</div>
              <div style={{ ...monoStyle, fontSize: 15, color: C.muted, marginTop: 8 }}>
                place 10 · 20 · 40 · 80 · move 1 + floor((wave − 1) / 3) · removal free
              </div>
            </div>
            <div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 16, paddingTop: 14 }}>
              <div style={labelStyle}>income/min on the board</div>
              <div style={{ ...monoStyle, fontSize: 15, color: C.muted, marginTop: 8 }}>
                rolling 30-second gain only — spending and reset do not make it negative
              </div>
            </div>
            <div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 16, paddingTop: 14 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <div style={labelStyle}>run readout · six board counters</div>
                <Claim kind="proposed" />
              </div>
              <div style={{ ...monoStyle, fontSize: 14, color: C.ivory, marginTop: 8 }}>
                integrity · resource · income/min · kills · highest · restarts
              </div>
              <div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 6 }}>
                highest and restarts are the run's memory; the other four are the present reading
              </div>
            </div>
            <div style={{ flex: 1 }} />
            <div style={{ ...monoStyle, fontSize: 13, color: C.muted }}>
              credits are a wallet, not a part of the tower
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="rule" cite="world.rs:76-84; world.rs:1039-1046">
        <Claim kind="settled" />
        A kill pays the type's value times the wave multiplier. The wallet starts at 30 and carries
        across a retry.
      </Margin>
      <Margin kind="source" cite="htd-web/src/shell/feed.ts:34-60">
        <Claim kind="settled" />
        The board's income is a feed-side rolling gain, not a server counter. It is a reading of
        arrivals, not a promise of future credits.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Economy;
