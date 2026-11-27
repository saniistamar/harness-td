import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import { Glyph, type EnemyKind } from '../components/Pie';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, monoStyle } from '../theme';

const SYMBOLS: Array<{ kind: EnemyKind; name: string; leak: string; note: string; hp: number }> = [
  { kind: 'fork', name: 'chaser', leak: '−5', note: 'quick, thin', hp: 0.62 },
  { kind: 'triangle', name: 'swarm', leak: '−3', note: 'half health, faster', hp: 0.8 },
  { kind: 'hexagon', name: 'tank', leak: '−10', note: 'triple health, slow', hp: 0.45 },
  { kind: 'ring', name: 'shield', leak: '−15', note: 'beams bounce off', hp: 1 },
];

const Panel = ({ s }: { s: (typeof SYMBOLS)[number] }) => (
  <div style={{ border: `1px solid ${C.ring}`, borderRadius: 'var(--osd-radius)', background: C.surface, padding: 18, display: 'flex', gap: 20, alignItems: 'center' }}>
    <svg viewBox="-30 -30 60 60" style={{ width: 150, height: 150, flexShrink: 0 }}>
      <circle cx={0} cy={0} r={25} fill="none" stroke={C.ring} strokeDasharray="3 4" />
      <Glyph kind={s.kind} hp={s.hp} />
    </svg>
    <div style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <Claim kind="proposed" />
        <span style={{ fontFamily: DISPLAY, fontSize: 34, fontWeight: 600 }}>{s.name}</span>
      </div>
      <div style={{ fontFamily: MONO, fontSize: 28, color: 'var(--osd-accent)', marginTop: 9 }}>{s.leak}</div>
      <div style={{ ...monoStyle, fontSize: 14, color: C.muted, marginTop: 7 }}>{s.note}</div>
    </div>
  </div>
);

const Symbols: Page = () => (
  <div style={base}>
    <Head
      kicker="03 · the symbols"
      title="four enemy symbols"
      lede="One shape per archetype, plus a short health arc. The symbol is the skin; the numbers stay in the game sketchbook."
    />
    <Spread
      frame={
        <Frame tag="LANGUAGE 03 — ENEMY GLYPHS">
          <div style={{ height: '100%', boxSizing: 'border-box', padding: 20, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: 16 }}>
            {SYMBOLS.map((s) => (
              <Panel key={s.kind} s={s} />
            ))}
          </div>
        </Frame>
      }
    >
      <Margin kind="rule" cite="world.rs:168-188; 008 D8">
        <Claim kind="settled" />
        Leak damage is fixed per archetype and shields are beam-immune. The incumbent glyph contract
        reads vertex count, nose tick, health arc and a double outline.
      </Margin>
      <Margin kind="skin" cite="harness-td-pie · this spread">
        <Claim kind="proposed" />
        Fork, triangle, hexagon and ring are proposed line art. They do not replace the contract;
        they sit beside it in the margin.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Symbols;
