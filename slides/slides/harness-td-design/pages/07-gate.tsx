import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import NodeChip from '../components/NodeChip';
import Spread from '../components/Spread';
import Wire from '../components/Wire';
import { Tag } from '../components/Sketch';
import { C, DISPLAY, MONO, base, citeStyle, labelStyle, monoStyle, plateStyle, proseStyle } from '../theme';

const MiniArena = () => (
  <div
    style={{
      position: 'relative',
      width: 300,
      height: 280,
      border: `1px solid ${C.ring}`,
      background: C.ground,
      borderRadius: 4,
      overflow: 'hidden',
    }}
  >
    {[70, 110, 140].map((r) => (
      <div
        key={r}
        style={{
          position: 'absolute',
          left: 150 - r,
          top: 140 - r,
          width: r * 2,
          height: r * 2,
          borderRadius: '50%',
          border: `1px solid ${C.ringFaint}`,
        }}
      />
    ))}
    <div
      style={{
        position: 'absolute',
        left: 144,
        top: 134,
        width: 12,
        height: 12,
        border: `1px solid ${C.ivory}`,
        background: C.surface,
        transform: 'rotate(30deg)',
      }}
    />
    <div style={{ position: 'absolute', left: 88, top: 70, width: 8, height: 8, background: C.surface, border: `1px solid ${C.muted}` }} />
    <div style={{ position: 'absolute', left: 206, top: 186, width: 8, height: 8, background: C.surface, border: `1px solid ${C.muted}` }} />
  </div>
);

const Rail = ({ rows }: { rows: string[] }) => (
  <div style={{ ...plateStyle, padding: 10, display: 'flex', flexDirection: 'column', gap: 5 }}>
    {rows.map((r) => (
      <div key={r} style={{ ...monoStyle, fontSize: 12, color: C.muted }}>
        {r}
      </div>
    ))}
  </div>
);

const Shelf = ({ title, items }: { title: string; items: [string, string][] }) => (
  <div style={{ ...plateStyle, padding: 10 }}>
    <div style={{ ...labelStyle, fontSize: 10 }}>{title}</div>
    {items.map(([name, state]) => (
      <div key={name} style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
        <span style={{ ...monoStyle, fontSize: 12 }}>{name}</span>
        <span style={{ ...monoStyle, fontSize: 11, color: state === 'live' ? C.sage : C.muted }}>{state}</span>
      </div>
    ))}
  </div>
);

const Gate: Page = () => (
  <div style={base}>
    <Head
      kicker="07 · cross the gate"
      title="play is one deliberate step"
      lede="Viewing stays open. Editing opens as a full-window workspace; the gate is the only door and it keeps one builder."
    />
    <Spread
      frame={
        <Frame tag="screen 02 — the workspace · coarse">
          <div style={{ padding: 16, height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              style={{
                ...plateStyle,
                height: 56,
                display: 'flex',
                alignItems: 'center',
                gap: 18,
                padding: '0 14px',
              }}
            >
              <span style={{ fontFamily: DISPLAY, fontSize: 24 }}>harness-td</span>
              <span style={{ ...monoStyle, fontSize: 12, color: C.muted }}>wave 07</span>
              <span style={{ ...monoStyle, fontSize: 12, color: 'var(--osd-accent)' }}>ARMORED</span>
              <span style={{ ...monoStyle, fontSize: 12, color: C.sage, marginLeft: 8 }}>LIVE</span>
              <span
                style={{
                  marginLeft: 'auto',
                  border: `1px solid ${C.amberDim}`,
                  color: 'var(--osd-accent)',
                  fontFamily: MONO,
                  fontSize: 12,
                  letterSpacing: '0.12em',
                  padding: '7px 12px',
                }}
              >
                close override
              </span>
            </div>

            <div style={{ display: 'flex', gap: 12, flex: 1, minHeight: 0 }}>
              <div style={{ width: 324, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <MiniArena />
                <Rail
                  rows={['module select', 'place at click', 'place auto', 'remove module', 'reset world', 'hint: pick, then place']}
                />
              </div>

              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
                <div
                  style={{
                    ...plateStyle,
                    flex: 1,
                    background: C.node,
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  <div style={{ position: 'absolute', left: 14, top: 12, ...labelStyle, fontSize: 10 }}>
                    graph — max area
                  </div>
                  <NodeChip label="start" x={50} y={80} cost="0" />
                  <NodeChip label="guard" x={50} y={220} cost="1" selected />
                  <NodeChip label="fire" x={50} y={360} cost="3" />
                  <Wire x={155} y={156} length={64} vertical />
                  <Wire x={155} y={296} length={64} vertical />
                </div>
                <div style={{ ...plateStyle, padding: '8px 12px', display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ ...monoStyle, fontSize: 11, color: C.sage }}>live · 20 Hz</span>
                  <span style={{ ...monoStyle, fontSize: 11, color: C.muted }}>status rail</span>
                </div>
              </div>

              <div style={{ width: 244, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <Shelf title="palette" items={[['start', 'flow'], ['guard', 'flow'], ['target', 'value']]} />
                <Shelf title="examples" items={[['guard-v3', 'live'], ['shield-mix', 'idle']]} />
                <Shelf title="library" items={[['guard-v3', 'live'], ['sweeper', 'idle']]} />
              </div>
            </div>
          </div>
          <Tag x={16} y={590} color="var(--osd-accent)">344 px — the arena's width token</Tag>
        </Frame>
      }
    >
      <Margin kind="system" cite="DESIGN.md § Layout · § Components; 008 D13">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> Full-window grid: top strip with the gate at its right end;
          miniature plus arena rail left; graph centre with the status rail; shelf palette →
          examples → library. One gate builder, two seats: the board and the strip.
        </p>
      </Margin>
      <Margin kind="game" cite="PRODUCT.md § Open product decision; 008 D13/R15">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> Editing is one deliberate step from viewing. The gate renders
          the affordance; it does not invent the auth.
        </p>
        <p style={{ margin: '8px 0 0' }}>
          <Claim kind="question" /> Password, something else, or no lock at all? Still the
          product's open decision.
        </p>
      </Margin>
      <div style={{ ...proseStyle, fontSize: 15, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
        The Board drawer this page used to draw is gone. The workspace replaced it (008 D13).
        <div style={{ ...monoStyle, fontSize: 11, marginTop: 4 }}>
          <span style={citeStyle}>stale fact removed; source: 008 D13</span>
        </div>
      </div>
    </Spread>
    <Footer />
  </div>
);

export default Gate;
