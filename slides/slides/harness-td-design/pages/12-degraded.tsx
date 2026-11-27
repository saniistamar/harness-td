import type { Page } from '@open-slide/core';
import Footer from '../components/Footer';
import Head from '../components/Head';
import { C, base, labelStyle, ledeStyle, plateStyle } from '../theme';

const Degraded: Page = () => (
  <div style={base}>
    <Head
      kicker="degraded mode"
      title="degraded is a valid state"
      lede="When the oracle cannot answer, the node draws from the hidden stream and the world says so."
    />
    <div style={{ display: 'flex', gap: 24, height: 430, marginTop: 58 }}>
      <div style={{ ...plateStyle, width: 560, padding: 30 }}>
        <div style={labelStyle}>board status — world row</div>
        <div
          style={{
            marginTop: 26,
            border: `1px solid ${C.danger}`,
            color: C.danger,
            padding: '20px 24px',
            fontSize: 30,
            letterSpacing: '0.08em',
          }}
        >
          oracle degraded · fallback draws
        </div>
        <div style={{ ...ledeStyle, fontSize: 26, marginTop: 28 }}>
          any fallback ingestion raises the bit. only a jev answer clears it.
        </div>
      </div>
      <div style={{ ...plateStyle, flex: 1, padding: 30 }}>
        <div style={labelStyle}>answer row</div>
        <div style={{ ...ledeStyle, fontSize: 27, marginTop: 20 }}>
          source: fallback
          <br />
          model: stream
          <br />
          answer: true
        </div>
        <div style={{ ...labelStyle, marginTop: 34 }}>editor badge</div>
        <div
          style={{
            display: 'inline-block',
            marginTop: 14,
            border: `1px solid ${C.amberDim}`,
            color: 'var(--osd-accent)',
            padding: '8px 14px',
            fontSize: 22,
          }}
        >
          decide.noul · degraded
        </div>
      </div>
    </div>
    <p style={{ ...ledeStyle, marginTop: 32, maxWidth: 1600, color: C.muted }}>
      "jev not working is valid, the node just picks randomly, just add an
      indiciator somewhere for the user to know it's degraded." — the user,
      2026-11-26.
    </p>
    <Footer />
  </div>
);

export default Degraded;
