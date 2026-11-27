import type { Page } from '@open-slide/core';
import Footer from '../components/Footer';
import Head from '../components/Head';
import { C, base, labelStyle, plateStyle } from '../theme';

const Rows: Page = () => (
  <div style={base}>
    <Head
      kicker="the data"
      title="the board tells the truth"
      lede="Every surface reads a public row. The first subscription application renders silently."
    />
    <div style={{ ...plateStyle, marginTop: 54, padding: 34 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          borderBottom: `1px solid ${C.ring}`,
          paddingBottom: 18,
          ...labelStyle,
        }}
      >
        <span style={{ width: 420 }}>row</span>
        <span style={{ flex: 1 }}>surface</span>
        <span style={{ width: 300 }}>cadence</span>
      </div>
      <div style={{ display: 'flex', padding: '21px 0', borderBottom: `1px solid ${C.ringFaint}`, fontSize: 30 }}>
        <span style={{ width: 420, color: C.amber }}>world</span>
        <span style={{ flex: 1 }}>integrity · resource · kills · degradation</span>
        <span style={{ width: 300, color: C.muted }}>20 Hz</span>
      </div>
      <div style={{ display: 'flex', padding: '21px 0', borderBottom: `1px solid ${C.ringFaint}`, fontSize: 30 }}>
        <span style={{ width: 420, color: C.amber }}>wave_states</span>
        <span style={{ flex: 1 }}>wave number · clock · roll announcement</span>
        <span style={{ width: 300, color: C.muted }}>boundary</span>
      </div>
      <div style={{ display: 'flex', padding: '21px 0', borderBottom: `1px solid ${C.ringFaint}`, fontSize: 30 }}>
        <span style={{ width: 420, color: C.amber }}>modules</span>
        <span style={{ flex: 1 }}>LIVE · STAGED · IDLE roster</span>
        <span style={{ width: 300, color: C.muted }}>on push</span>
      </div>
      <div style={{ display: 'flex', padding: '21px 0', borderBottom: `1px solid ${C.ringFaint}`, fontSize: 30 }}>
        <span style={{ width: 420, color: C.amber }}>enemies · projectiles</span>
        <span style={{ flex: 1 }}>the arena canvas, interpolated</span>
        <span style={{ width: 300, color: C.muted }}>20 Hz</span>
      </div>
      <div style={{ display: 'flex', padding: '21px 0', fontSize: 30 }}>
        <span style={{ width: 420, color: C.amber }}>decide_answers</span>
        <span style={{ flex: 1 }}>value.decision, source, model</span>
        <span style={{ width: 300, color: C.muted }}>on answer</span>
      </div>
    </div>
    <Footer />
  </div>
);

export default Rows;
