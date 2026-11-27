import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const TYPES = [
  ['chaser', '×1', '×1', '10', '−5', '1', 'first archetype'],
  ['swarm', '×0.5', '×1.67', '7', '−3', '1', 'fast and thin'],
  ['tank', '×3', '×0.67', '14', '−10', '3', 'slow and heavy'],
  ['shield', '×8', '×0.5', '16', '−15', '2', 'beam-immune'],
] as const;

const HEADERS = ['type', 'HP', 'speed', 'radius', 'leak', 'value', 'note'];

const Enemies: Page = () => (
  <div style={base}>
    <Head
      kicker="03 · the enemies"
      title="four types, fixed rules"
      lede="Stats are set at spawn from the wave curve and the type's multipliers. Every enemy moves straight toward the tower."
    />
    <Spread
      frame={
        <Frame tag="MECHANISM 03 — ARCHETYPES">
          <div style={{ padding: '24px 26px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr repeat(5, 0.8fr) 1.5fr', gap: 8, paddingBottom: 12 }}>
              {HEADERS.map((h) => (
                <span key={h} style={labelStyle}>{h}</span>
              ))}
            </div>
            {TYPES.map((row) => (
              <div key={row[0]} style={{ display: 'grid', gridTemplateColumns: '1fr repeat(5, 0.8fr) 1.5fr', gap: 8, alignItems: 'center', borderTop: `1px solid ${C.ring}`, padding: '22px 0' }}>
                <span style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: 600 }}>{row[0]}</span>
                {row.slice(1, 6).map((cell, i) => (
                  <span key={i} style={{ fontFamily: MONO, fontSize: i === 4 ? 20 : 16, color: i === 4 ? 'var(--osd-accent)' : C.ivory }}>{cell}</span>
                ))}
                <span style={{ ...monoStyle, fontSize: 13, color: C.muted }}>{row[6]}</span>
              </div>
            ))}
            <div style={{ flex: 1 }} />
            <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 12, ...monoStyle, fontSize: 13, color: C.muted }}>
              mix by wave: 1–2 chaser · 3–4 + swarm · 5–7 + tank · 8+ + shield
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="rule" cite="world.rs:113-190; world.rs:884-965">
        <Claim kind="settled" />
        Spawn angle comes from the hidden chain. Position starts on the 800-unit rim; HP, speed and
        radius come from the wave curve times the type's ratios.
      </Margin>
      <Margin kind="source" cite="world.rs:185-188; world.rs:996-1024">
        <Claim kind="settled" />
        Shield is beam-immune: a tracer draws, but no damage lands. Shells and mixed programs still work.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Enemies;
