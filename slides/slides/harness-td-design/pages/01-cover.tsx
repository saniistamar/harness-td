import type { Page } from '@open-slide/core';
import { Glyph } from '../components/Arena';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import { C, DISPLAY, MONO, base, kickerStyle, labelStyle, ledeStyle } from '../theme';

const rings = [280, 210, 140, 70];

const Cover: Page = () => (
  <div style={{ ...base, paddingTop: 150 }}>
    <div style={kickerStyle}>a sketchbook · 2026-11-27</div>
    <h1
      style={{
        fontFamily: DISPLAY,
        fontSize: 150,
        fontWeight: 700,
        lineHeight: 0.95,
        margin: '26px 0 0',
        letterSpacing: '-0.01em',
      }}
    >
      harness-td
    </h1>
    <div
      style={{
        fontFamily: DISPLAY,
        fontSize: 72,
        color: 'var(--osd-accent)',
        letterSpacing: '0.02em',
        marginTop: 14,
      }}
    >
      design sketchbook
    </div>
    <p style={{ ...ledeStyle, maxWidth: 1040, marginTop: 40, fontSize: 30 }}>
      the tower holds the line while the world runs — rewrite its modules to
      survive.
    </p>

    <div style={{ display: 'flex', gap: 18, marginTop: 46, alignItems: 'center' }}>
      <span style={{ ...labelStyle, fontSize: 13 }}>one spectator session · sixteen spreads</span>
      <span style={{ fontFamily: MONO, fontSize: 13, color: C.muted }}>·</span>
      <span style={{ ...labelStyle, fontSize: 13 }}>a dated reading of the source</span>
    </div>

    <div style={{ marginTop: 'auto', display: 'flex', gap: 40, alignItems: 'flex-end' }}>
      <div style={{ maxWidth: 900 }}>
        <div style={{ ...labelStyle, fontSize: 12 }}>the source wins</div>
        <div style={{ fontFamily: MONO, fontSize: 14, color: C.muted, marginTop: 8, lineHeight: 1.6 }}>
          DESIGN.md · PRODUCT.md · harness-td/002 · 006 · 008
          <br />
          every claim carries a citation; every mark says what it is
        </div>
      </div>
      <div style={{ display: 'flex', gap: 26, fontFamily: MONO, fontSize: 12, color: C.muted, letterSpacing: '0.06em' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center' }}>
          <Claim kind="settled" /> settled
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center' }}>
          <Claim kind="proposed" /> proposed
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center' }}>
          <Claim kind="question" /> open
        </span>
      </div>
    </div>

    <svg
      width={620}
      height={620}
      viewBox="0 0 620 620"
      style={{ position: 'absolute', right: 92, top: 150 }}
    >
      {rings.map((r) => (
        <circle
          key={r}
          cx={310}
          cy={310}
          r={r}
          fill="none"
          stroke={r === 280 ? C.ring : C.ringFaint}
          strokeWidth={1}
          strokeDasharray={r === 210 ? '6 6' : undefined}
        />
      ))}
      <polygon
        points="310,276 339,293 339,327 310,344 281,327 281,293"
        fill={C.surface}
        stroke={C.ivory}
        strokeWidth={1.5}
      />
      <polygon
        points="310,268 348,289 348,331 310,352 272,331 272,289"
        fill="none"
        stroke={C.muted}
        strokeWidth={1}
      />
      <Glyph x={180} y={200} r={12} n={3} health={0.8} rot={40} />
      <Glyph x={452} y={228} r={16} n={4} health={0.5} shield rot={15} />
      <Glyph x={408} y={468} r={18} n={6} health={0.9} ghost rot={0} />
      <Glyph x={196} y={452} r={9} n={3} health={0.2} rot={-70} />
    </svg>
    <div
      style={{
        position: 'absolute',
        right: 108,
        top: 746,
        fontFamily: MONO,
        fontSize: 12,
        color: C.muted,
        letterSpacing: '0.08em',
      }}
    >
      construction — not a screen
    </div>

    <Footer />
  </div>
);

export default Cover;
