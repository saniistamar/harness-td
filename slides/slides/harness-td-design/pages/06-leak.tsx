import type { Page } from '@open-slide/core';
import type { ReactNode } from 'react';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, citeStyle, labelStyle, monoStyle, proseStyle } from '../theme';

type PanelProps = {
  n: string;
  title: string;
  children: ReactNode;
  caption: string;
  danger?: boolean;
};

const Panel = ({ n, title, children, caption, danger = false }: PanelProps) => (
  <div
    style={{
      width: 280,
      height: 520,
      border: `1px ${danger ? 'solid' : 'dashed'} ${danger ? C.danger : C.ring}`,
      borderRadius: 'var(--osd-radius)',
      padding: 16,
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      background: danger ? 'rgba(226,88,74,0.04)' : 'transparent',
    }}
  >
    <div style={{ ...monoStyle, fontSize: 11, color: C.muted, letterSpacing: '0.12em' }}>{n}</div>
    <div style={{ fontFamily: DISPLAY, fontSize: 28, fontWeight: 700, marginTop: 6 }}>{title}</div>
    <div style={{ flex: 1, marginTop: 12, position: 'relative' }}>{children}</div>
    <div style={{ ...proseStyle, fontSize: 15, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
      {caption}
    </div>
  </div>
);

const MiniBoard = ({ wave, integrity, live }: { wave: string; integrity: string; live: boolean }) => (
  <div style={{ border: `1px solid ${C.ring}`, padding: 10 }}>
    <div style={{ fontFamily: DISPLAY, fontSize: 18 }}>harness-td</div>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
      <span style={{ ...monoStyle, fontSize: 12 }}>wave {wave}</span>
      <span style={{ ...monoStyle, fontSize: 12, color: live ? C.sage : C.muted }}>
        {live ? 'LIVE' : 'IDLE'}
      </span>
    </div>
    <div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 6 }}>integrity {integrity}</div>
  </div>
);

const Leak: Page = () => (
  <div style={base}>
    <Head
      kicker="06 · the leak"
      title="the first failure begs a rewrite"
      lede="The boot sweeper connects but cannot clear. A wave-1 chaser reaches the tower in about fifty of the wave's sixty seconds."
    />
    <Spread
      frame={
        <Frame tag="the first act · four moments">
          <div style={{ display: 'flex', gap: 18, padding: '40px 26px 0' }}>
            <Panel
              n="01 · boot"
              title="one module"
              caption="The naive sweeper is deliberately beatable: it connects, it cannot clear."
            >
              <MiniBoard wave="01" integrity="100" live />
              <div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 10 }}>
                scorecard · sweeper connects, cannot clear
              </div>
            </Panel>
            <Panel
              n="02 · 00:10"
              title="the rim"
              caption="A chaser crosses the spawn rim. Nothing on the board asks for attention yet."
            >
              <svg width={240} height={190} viewBox="0 0 240 190">
                <polygon points="40,60 62,50 54,78" fill="none" stroke={C.ivory} strokeWidth={2} />
                <line x1={52} y1={64} x2={64} y2={52} stroke={C.ivory} strokeWidth={2} />
                <path d="M 62 70 L 142 98" stroke={C.danger} strokeDasharray="6 5" strokeWidth={1.5} fill="none" />
                <polygon points="160,100 174,92 174,108 160,116 146,108 146,92" fill={C.surface} stroke={C.ivory} strokeWidth={1.5} />
                <polygon points="160,84 177,94 177,114 160,124 143,114 143,94" fill="none" stroke={C.muted} strokeWidth={1} />
                <text x={40} y={96} fill={C.muted} fontFamily={MONO} fontSize={11}>chaser</text>
                <text x={146} y={146} fill={C.muted} fontFamily={MONO} fontSize={11}>tower</text>
              </svg>
              <div style={{ ...monoStyle, fontSize: 11, color: C.muted, position: 'absolute', left: 20, bottom: 12 }}>
                vertex 3 · nose · health arc
              </div>
            </Panel>
            <Panel n="03 · 00:52" title="the leak" danger caption="The world leaks. The loss flash is the error family's job, not a second accent.">
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  border: `1px solid ${C.danger}`,
                  borderRadius: 4,
                  boxShadow: `inset 0 0 70px ${C.danger}`,
                  opacity: 0.7,
                }}
              />
              <div style={{ ...monoStyle, fontSize: 12, color: C.danger, position: 'absolute', left: 18, top: 18 }}>
                leak path → tower
              </div>
              <div style={{ ...monoStyle, fontSize: 12, color: C.danger, position: 'absolute', left: 18, bottom: 18 }}>
                integrity 0
              </div>
            </Panel>
            <Panel
              n="04 · notice"
              title="the rewrite"
              caption="The gate is the invitation. The editor opens on the leaking module, leak still visible in the miniature."
            >
              <MiniBoard wave="01" integrity="0" live />
              <div
                style={{
                  marginTop: 14,
                  border: `1px solid ${C.amberDim}`,
                  color: 'var(--osd-accent)',
                  textAlign: 'center',
                  padding: '8px 10px',
                  fontFamily: MONO,
                  fontSize: 12,
                  letterSpacing: '0.12em',
                }}
              >
                play — rewrite
              </div>
            </Panel>
          </div>
          <div
            style={{
              position: 'absolute',
              left: 26,
              right: 26,
              bottom: 20,
              display: 'flex',
              justifyContent: 'space-between',
              borderTop: `1px solid ${C.ring}`,
              paddingTop: 10,
            }}
          >
            <div style={{ ...proseStyle, fontSize: 15, color: C.muted }}>
              one wave · sixty seconds · the boot defense visibly bleeds
            </div>
            <div style={citeStyle}>PRODUCT.md § Positioning; scorecard.rs; world.rs BASE_ENEMY_SPEED</div>
          </div>
        </Frame>
      }
    >
      <Margin kind="system" cite="DESIGN.md § Colors · § Components">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> The loss flash is an inset red bloom on the stage frame.
          Danger never becomes a second accent; the gate stays the one amber affordance.
        </p>
      </Margin>
      <Margin kind="game" cite="PRODUCT.md § Positioning; 008 P9.1">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> The boot program is the invitation. Failure is the teacher
          that makes a rewrite feel necessary, not a bug to hide.
        </p>
        <p style={{ margin: '8px 0 0' }}>
          <Claim kind="question" /> How long before a spectator understands the fix is theirs?
          The deck cannot answer that in a still.
        </p>
      </Margin>
      <div style={{ ...monoStyle, fontSize: 11, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
        <span style={labelStyle}>note </span>the wave-1 number is a fact from the sim, not a
        claim about the first session's feel.
      </div>
    </Spread>
    <Footer />
  </div>
);

export default Leak;
