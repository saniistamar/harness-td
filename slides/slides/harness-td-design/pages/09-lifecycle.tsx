import type { Page } from '@open-slide/core';
import Footer from '../components/Footer';
import Head from '../components/Head';
import Step from '../components/Step';
import { C, base, labelStyle, ledeStyle, plateStyle } from '../theme';

const Lifecycle: Page = () => (
  <div style={base}>
    <Head
      kicker="the lifecycle"
      title="a push becomes behavior"
      lede="The staged row is the promise. The next tick makes it true."
    />
    <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: 72 }}>
      <Step n="01" title="author" detail="place nodes and wires in the override drawer" />
      <div style={{ fontSize: 38, color: C.amberDeep }}>→</div>
      <Step n="02" title="validate" detail="server checks shape, costs, exec cycles" />
      <div style={{ fontSize: 38, color: C.amberDeep }}>→</div>
      <Step n="03" title="stage" detail="pendingJson lands; roster reads STAGED" />
      <div style={{ fontSize: 38, color: C.amberDeep }}>→</div>
      <Step n="04" title="swap" detail="next tick carries the frame by node identity" />
    </div>
    <div
      style={{
        ...plateStyle,
        height: 180,
        marginTop: 56,
        padding: 24,
        display: 'flex',
        alignItems: 'center',
        gap: 36,
      }}
    >
      <div style={{ ...labelStyle, width: 200 }}>refusal surface</div>
      <div
        style={{
          border: `1px solid ${C.danger}`,
          color: C.danger,
          padding: '14px 20px',
          fontSize: 26,
        }}
      >
        E_CYCLE — exec graph contains a loop
      </div>
      <div style={{ ...ledeStyle, fontSize: 26 }}>
        The refusal stays on screen until the next attempt. The old program
        keeps running.
      </div>
    </div>
    <Footer />
  </div>
);

export default Lifecycle;
