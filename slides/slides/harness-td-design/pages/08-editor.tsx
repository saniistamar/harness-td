import type { Page } from '@open-slide/core';
import Footer from '../components/Footer';
import Head from '../components/Head';
import NodeChip, { NODE_HEIGHT, NODE_WIDTH } from '../components/NodeChip';
import Wire from '../components/Wire';
import { C, base, labelStyle, ledeStyle, plateStyle } from '../theme';

const rowTop = 110;
const rowBottom = 320;
const startX = 60;
const centreX = 340;
const endX = 660;
const midY = rowTop + NODE_HEIGHT / 2;

const Editor: Page = () => (
  <div style={base}>
    <Head
      kicker="screen 03 — the node editor"
      title="the program is the protagonist"
      lede="Flow nodes spend ticks. Value nodes are pure. One module owns one execution frame."
    />
    <div
      style={{
        ...plateStyle,
        height: 500,
        marginTop: 54,
        padding: 26,
        display: 'flex',
        gap: 22,
      }}
    >
      <div style={{ width: 270, ...plateStyle, padding: 18 }}>
        <div style={labelStyle}>flow</div>
        <div style={{ ...ledeStyle, fontSize: 23, marginTop: 12, lineHeight: 1.5 }}>
          start
          <br />
          rotate
          <br />
          fire
          <br />
          wait
          <br />
          if
        </div>
        <div style={{ ...labelStyle, marginTop: 22 }}>value</div>
        <div style={{ ...ledeStyle, fontSize: 23, marginTop: 12, lineHeight: 1.5 }}>
          target
          <br />
          bearing
          <br />
          lead
          <br />
          constant
        </div>
      </div>
      <div
        style={{
          flex: 1,
          background: C.node,
          border: `1px solid ${C.ring}`,
          borderRadius: 'var(--osd-radius)',
          position: 'relative',
        }}
      >
        <div style={{ position: 'absolute', left: 34, top: 26, ...labelStyle }}>
          program graph — flow + value nodes
        </div>
        <NodeChip label="start" x={startX} y={rowTop} cost="0" />
        <NodeChip label="rotate" x={centreX} y={rowTop} cost="1" selected />
        <NodeChip label="fire" x={endX} y={rowTop} cost="3" />
        <NodeChip label="target" x={centreX} y={rowBottom} cost="free" />
        <NodeChip label="wait" x={endX} y={rowBottom} cost="1" />
        <Wire x={startX + NODE_WIDTH} y={midY} length={centreX - startX - NODE_WIDTH} />
        <Wire x={centreX + NODE_WIDTH} y={midY} length={endX - centreX - NODE_WIDTH} />
        <Wire
          x={centreX + NODE_WIDTH / 2}
          y={rowTop + NODE_HEIGHT}
          length={rowBottom - rowTop - NODE_HEIGHT}
          vertical
        />
        <Wire
          x={endX + NODE_WIDTH / 2}
          y={rowTop + NODE_HEIGHT}
          length={rowBottom - rowTop - NODE_HEIGHT}
          vertical
        />
      </div>
      <div style={{ width: 310, ...plateStyle, padding: 18 }}>
        <div style={labelStyle}>selected — rotate</div>
        <div style={{ ...ledeStyle, fontSize: 25, marginTop: 18 }}>
          speed: value
          <br />
          tick cost: 1
          <br />
          exec out: next
        </div>
        <div style={{ ...labelStyle, marginTop: 40, color: 'var(--osd-accent)' }}>
          node badge: decide.*
        </div>
        <div style={{ ...ledeStyle, fontSize: 23, marginTop: 10 }}>
          an oracle node wears a marker even when idle
        </div>
      </div>
    </div>
    <p style={{ ...ledeStyle, fontSize: 28, marginTop: 24 }}>
      The palette mirrors the Rust registry. A refused graph never replaces the live one.
    </p>
    <Footer />
  </div>
);

export default Editor;
