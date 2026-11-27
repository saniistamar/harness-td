import type { Page } from '@open-slide/core';
import Cell from '../components/Cell';
import Footer from '../components/Footer';
import Head from '../components/Head';
import NodeChip from '../components/NodeChip';
import Row from '../components/Row';
import { C, base, labelStyle, ledeStyle, plateStyle } from '../theme';

const Override: Page = () => (
  <div style={base}>
    <Head
      kicker="screen 02 — play mode"
      title="play — manual override"
      lede="Viewing stays open. Editing is one deliberate step away behind a gate."
    />
    <div
      style={{
        ...plateStyle,
        height: 545,
        marginTop: 48,
        padding: 24,
        display: 'flex',
        gap: 24,
      }}
    >
      <div style={{ width: 1130, display: 'flex', gap: 16 }}>
        <div style={{ ...plateStyle, width: 250, padding: 18 }}>
          <div style={labelStyle}>palette</div>
          <div style={{ ...ledeStyle, fontSize: 24, marginTop: 16, lineHeight: 1.8 }}>
            start 0
            <br />
            rotate 1
            <br />
            fire 3
            <br />
            wait 1
            <br />
            decide.noul 40
          </div>
        </div>
        <div
          style={{
            ...plateStyle,
            flex: 1,
            background: C.node,
            position: 'relative',
            padding: 18,
          }}
        >
          <div style={labelStyle}>graph — click to place, drag to wire</div>
          <NodeChip label="start" x={60} y={80} cost="0" />
          <NodeChip label="rotate" x={340} y={80} cost="1" selected />
          <NodeChip label="fire" x={60} y={280} cost="3" />
        </div>
        <div style={{ width: 230, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ ...plateStyle, height: 250, padding: 18 }}>
            <div style={labelStyle}>library</div>
            <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 21 }}>
                <span>guard-v3</span>
                <span style={{ color: C.sage }}>live</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 21 }}>
                <span>shield-mix</span>
                <span style={{ color: C.muted }}>idle</span>
              </div>
            </div>
          </div>
          <div style={{ ...plateStyle, flex: 1, padding: 18 }}>
            <div style={labelStyle}>controls</div>
            <div
              style={{
                marginTop: 18,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                fontSize: 21,
                color: C.muted,
              }}
            >
              <span>push</span>
              <span>reset</span>
              <span>name</span>
            </div>
          </div>
        </div>
      </div>
      <div
        style={{
          width: 370,
          ...plateStyle,
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
        }}
      >
        <div style={labelStyle}>board stays visible</div>
        <Row label="wave">
          <Cell value="07" size={66} width={92} amber />
        </Row>
        <Row label="roll">
          <Cell value="ARMORED" size={46} width={160} amber />
        </Row>
        <div style={{ ...labelStyle, marginTop: 'auto' }}>close override · Esc</div>
      </div>
    </div>
    <p style={{ ...ledeStyle, marginTop: 26 }}>
      The auth mechanism is still undecided. The gate renders the affordance only.
    </p>
    <Footer />
  </div>
);

export default Override;
