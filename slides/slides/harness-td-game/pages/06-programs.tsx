import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import { NodeBox } from '../components/Plain';
import Spread from '../components/Spread';
import { C, base, labelStyle, monoStyle } from '../theme';

const Programs: Page = () => (
  <div style={base}>
    <Head
      kicker="06 · the program"
      title="flow steps, value facts"
      lede="Each module interprets a node program every tick. A valid load changes behavior within one tick; this screen only reads the result."
    />
    <Spread
      frame={
        <Frame tag="MECHANISM 06 — INTERPRETATION">
          <div style={{ padding: '20px 24px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={labelStyle}>one program · one module</span>
              <span style={{ ...monoStyle, fontSize: 12, color: C.muted }}>flow spends ticks · value is pure</span>
            </div>
            <div style={{ flex: 1, minHeight: 0 }}>
              <svg viewBox="0 0 1000 440" style={{ width: '100%', height: '100%' }} aria-hidden>
                <path d="M290 80 L350 80 M590 80 L650 80" stroke={C.ivory} strokeWidth={2} fill="none" />
                <path d="M470 170 L470 250 M780 170 L780 250" stroke={C.ring} strokeWidth={2} strokeDasharray="6 6" fill="none" />
                <NodeBox x={50} y={40} kind="flow" title="decide" cost="40t" />
                <NodeBox x={350} y={40} kind="flow" title="rotate +24°" cost="6t" />
                <NodeBox x={650} y={40} kind="flow" title="fire bolt" cost="4t" />
                <NodeBox x={350} y={250} kind="value" title="target" cost="pure" />
                <NodeBox x={650} y={250} kind="value" title="bearing" cost="pure" />
              </svg>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
              {[
                ['1', 'agent load trims + caps at 64 KiB'],
                ['2', 'compile, stage as pending'],
                ['3', 'next tick hydrates pending'],
                ['4', 'frame carries if id + type match'],
              ].map(([n, text]) => (
                <div key={n} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
                  <span style={{ fontFamily: 'var(--osd-font-mono, monospace)', fontSize: 12, color: 'var(--osd-accent)' }}>{n} · </span>
                  <span style={{ ...monoStyle, fontSize: 12, color: C.muted }}>{text}</span>
                </div>
              ))}
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="rule" cite="006 D3; language/registry.rs:94-200">
        <Claim kind="settled" />
        Flow nodes occupy ticks and capture inputs at entry; value nodes are pure. Decide costs 40
        ticks, one pending decision per module, 30-second TTL.
      </Margin>
      <Margin kind="source" cite="reducers.rs:692-735; language/interpret.rs:111-117">
        <Claim kind="settled" />
        A mismatch restarts the program: the frame, decision register and latch clear. A refused load
        leaves the old program running; the target mode resets to nearest.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Programs;
