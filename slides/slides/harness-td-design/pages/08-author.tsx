import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import NodeChip, { NODE_HEIGHT, NODE_WIDTH } from '../components/NodeChip';
import Spread from '../components/Spread';
import Wire from '../components/Wire';
import { Tag } from '../components/Sketch';
import { C, DISPLAY, MONO, base, citeStyle, labelStyle, monoStyle, plateStyle, proseStyle } from '../theme';

const top = 70;
const step = 140;
const mid = (y: number) => y + NODE_HEIGHT / 2;

const Author: Page = () => (
  <div style={base}>
    <Head
      kicker="08 · author"
      title="the program is the protagonist"
      lede="Flow nodes spend ticks. Value nodes are pure. The tick bill is the budget, not a footnote."
    />
    <Spread
      frame={
        <Frame tag="screen 03 — the editor · coarse">
          <div style={{ display: 'flex', gap: 12, padding: 16, height: '100%', boxSizing: 'border-box' }}>
            <div style={{ width: 240, ...plateStyle, padding: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 10, height: 10, background: C.flowHeader, border: `1px solid ${C.ring}` }} />
                <span style={{ ...labelStyle, fontSize: 10 }}>flow</span>
              </div>
              <div style={{ ...monoStyle, fontSize: 14, marginTop: 8, lineHeight: 1.7 }}>
                start · rotate · fire · wait · if
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 16 }}>
                <span style={{ width: 10, height: 10, background: C.valueHeader, border: `1px solid ${C.ring}` }} />
                <span style={{ ...labelStyle, fontSize: 10 }}>value</span>
              </div>
              <div style={{ ...monoStyle, fontSize: 14, marginTop: 8, lineHeight: 1.7 }}>
                target · bearing · lead
              </div>
              <div style={{ ...proseStyle, fontSize: 14, color: C.muted, marginTop: 20 }}>
                click to place. drag to wire. a value chip is an input, never an execution step.
              </div>
            </div>

            <div
              style={{
                flex: 1,
                ...plateStyle,
                background: C.node,
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              <div style={{ position: 'absolute', left: 14, top: 12, ...labelStyle, fontSize: 10 }}>
                program graph
              </div>
              <NodeChip label="start" x={40} y={top} cost="0" />
              <NodeChip label="rotate" x={40} y={top + step} cost="1" selected />
              <NodeChip label="fire" x={40} y={top + step * 2} cost="3" />
              <NodeChip label="wait" x={40} y={top + step * 3} cost="1" />
              <NodeChip label="target" x={300} y={top + step} cost="0" kind="value" />
              <NodeChip label="bearing" x={300} y={top + step * 2} cost="0" kind="value" />
              <Wire x={40 + NODE_WIDTH / 2} y={top + NODE_HEIGHT} length={step - NODE_HEIGHT} vertical />
              <Wire x={40 + NODE_WIDTH / 2} y={top + step + NODE_HEIGHT} length={step - NODE_HEIGHT} vertical />
              <Wire x={40 + NODE_WIDTH / 2} y={top + step * 2 + NODE_HEIGHT} length={step - NODE_HEIGHT} vertical />
              <Wire x={40 + NODE_WIDTH} y={mid(top + step)} length={300 - 40 - NODE_WIDTH} />
              <Wire x={40 + NODE_WIDTH} y={mid(top + step * 2)} length={300 - 40 - NODE_WIDTH} />
              <Tag x={40} y={top + step * 3 + NODE_HEIGHT + 24}>one frame · one pass</Tag>
            </div>

            <div style={{ width: 260, ...plateStyle, padding: 14 }}>
              <div style={{ ...labelStyle, fontSize: 10 }}>selected — rotate</div>
              <div style={{ ...monoStyle, fontSize: 13, marginTop: 10, lineHeight: 1.7 }}>
                speed ← value
                <br />
                tick cost 1
                <br />
                exec out next
              </div>
              <div style={{ ...labelStyle, fontSize: 10, marginTop: 18 }}>the bill</div>
              <div style={{ ...monoStyle, fontSize: 13, marginTop: 6 }}>0 + 1 + 3 + 1 = 5 ticks</div>
              <div
                style={{
                  marginTop: 8,
                  height: 8,
                  border: `1px solid ${C.ring}`,
                  position: 'relative',
                }}
              >
                <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: 'var(--osd-accent)' }} />
              </div>
              <div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 6 }}>
                wave: 1200 ticks
              </div>
              <div style={{ ...proseStyle, fontSize: 14, color: C.muted, marginTop: 18, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
                The bar is honest about what a still can show: five ticks is a sliver of a wave.
              </div>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="system" cite="DESIGN.md § Colors · § Components">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> Flow nodes wear the amber-olive header; pure values wear
          slate. The lede and the pixels now say the same thing.
        </p>
      </Margin>
      <Margin kind="game" cite="006 D3; 008 Current state">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> A tick is attention. Costs are the language's budget, and the
          wave's 1200 ticks are the clock they spend against.
        </p>
        <p style={{ margin: '8px 0 0' }}>
          <Claim kind="question" /> With one optimal program, the game is over. Where is the
          pressure that forces a second? (See 10.)
        </p>
      </Margin>
      <div style={{ ...monoStyle, fontSize: 11, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
        <span style={labelStyle}>demo data </span>the pass costs are illustrative; the 1200-tick
        wave is pinned.
        <div style={{ marginTop: 4 }}>
          <span style={citeStyle}>sources: PRODUCT.md § Operating Context; world.rs</span>
        </div>
      </div>
    </Spread>
    <Footer />
  </div>
);

export default Author;
