import type { Page } from '@open-slide/core';
import Footer from '../components/Footer';
import Head from '../components/Head';
import { C, base, labelStyle, plateStyle } from '../theme';

const Inventory: Page = () => (
  <div style={base}>
    <Head
      kicker="surface inventory"
      title="what the UI must show"
      lede="One signal per state. Every state has a place on the board or the field."
    />
    <div style={{ ...plateStyle, marginTop: 50, padding: 32 }}>
      <div style={{ display: 'flex', ...labelStyle, paddingBottom: 16, borderBottom: `1px solid ${C.ring}` }}>
        <span style={{ width: 380 }}>state</span>
        <span style={{ width: 500 }}>surface</span>
        <span style={{ flex: 1 }}>source</span>
      </div>
      <div style={{ display: 'flex', padding: '19px 0', fontSize: 29, borderBottom: `1px solid ${C.ringFaint}` }}>
        <span style={{ width: 380, color: C.amber }}>wave roll</span>
        <span style={{ width: 500 }}>split-flap cell + banner</span>
        <span style={{ flex: 1, color: C.muted }}>wave_states</span>
      </div>
      <div style={{ display: 'flex', padding: '19px 0', fontSize: 29, borderBottom: `1px solid ${C.ringFaint}` }}>
        <span style={{ width: 380, color: C.amber }}>program staged</span>
        <span style={{ width: 500 }}>roster LIVE / STAGED / IDLE</span>
        <span style={{ flex: 1, color: C.muted }}>modules</span>
      </div>
      <div style={{ display: 'flex', padding: '19px 0', fontSize: 29, borderBottom: `1px solid ${C.ringFaint}` }}>
        <span style={{ width: 380, color: C.amber }}>push refused</span>
        <span style={{ width: 500 }}>refusal toast with E_ code</span>
        <span style={{ flex: 1, color: C.muted }}>push response</span>
      </div>
      <div style={{ display: 'flex', padding: '19px 0', fontSize: 29, borderBottom: `1px solid ${C.ringFaint}` }}>
        <span style={{ width: 380, color: C.amber }}>wave lost</span>
        <span style={{ width: 500 }}>red flash across the field</span>
        <span style={{ flex: 1, color: C.muted }}>restart count</span>
      </div>
      <div style={{ display: 'flex', padding: '19px 0', fontSize: 29, borderBottom: `1px solid ${C.ringFaint}` }}>
        <span style={{ width: 380, color: C.amber }}>oracle degraded</span>
        <span style={{ width: 500 }}>board chip + editor badge</span>
        <span style={{ flex: 1, color: C.muted }}>world.oracle_degraded</span>
      </div>
      <div style={{ display: 'flex', padding: '19px 0', fontSize: 29 }}>
        <span style={{ width: 380, color: C.amber }}>reconnecting</span>
        <span style={{ width: 500 }}>veil: "the board holds"</span>
        <span style={{ flex: 1, color: C.muted }}>SDK lifecycle</span>
      </div>
    </div>
    <Footer />
  </div>
);

export default Inventory;
