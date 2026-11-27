import type { Page } from '@open-slide/core';
import Footer from '../components/Footer';
import { C, base, kickerStyle, labelStyle, ledeStyle } from '../theme';

const Cover: Page = () => (
  <div style={{ ...base, paddingTop: 190 }}>
    <div
      style={{
        position: 'absolute',
        right: 110,
        top: 190,
        width: 560,
        height: 560,
        borderRadius: '50%',
        border: `1px solid ${C.ringFaint}`,
      }}
    />
    <div
      style={{
        position: 'absolute',
        right: 210,
        top: 290,
        width: 360,
        height: 360,
        borderRadius: '50%',
        border: `1px solid ${C.ring}`,
      }}
    />
    <div
      style={{
        position: 'absolute',
        right: 350,
        top: 430,
        width: 80,
        height: 80,
        borderRadius: '50%',
        border: `2px solid ${C.sage}`,
      }}
    />
    <div style={kickerStyle}>sketch 01 — design documentation</div>
    <h1
      style={{
        fontFamily: 'var(--osd-font-display)',
        fontSize: 'var(--osd-size-hero)',
        fontWeight: 700,
        lineHeight: 1,
        margin: '28px 0 0',
      }}
    >
      harness-td
    </h1>
    <div
      style={{
        fontFamily: 'var(--osd-font-display)',
        fontSize: 74,
        color: 'var(--osd-accent)',
        letterSpacing: '0.04em',
        marginTop: 18,
      }}
    >
      design sketchbook
    </div>
    <p style={{ ...ledeStyle, maxWidth: 1080, marginTop: 44 }}>
      the tower holds the line while the world runs — rewrite its modules to
      survive.
    </p>
    <div style={{ ...labelStyle, marginTop: 70 }}>
      the game · its screens · the rules behind them
    </div>
    <Footer />
  </div>
);

export default Cover;
