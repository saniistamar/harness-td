import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, citeStyle, labelStyle, monoStyle, plateStyle, proseStyle } from '../theme';

const Station = ({ n, title, detail }: { n: string; title: string; detail: string }) => (
  <div style={{ ...plateStyle, width: 276, height: 132, padding: 14, boxSizing: 'border-box' }}>
    <div style={{ ...monoStyle, fontSize: 10, color: C.muted }}>{n}</div>
    <div style={{ fontFamily: DISPLAY, fontSize: 28, fontWeight: 700, marginTop: 4 }}>{title}</div>
    <div style={{ ...proseStyle, fontSize: 14, color: C.muted, marginTop: 4 }}>{detail}</div>
  </div>
);

const Arrow = () => <div style={{ fontFamily: MONO, fontSize: 20, color: C.amberDeep, width: 22, textAlign: 'center' }}>→</div>;

const Roster = ({ state, color, ghost = false }: { state: string; color: string; ghost?: boolean }) => (
  <div
    style={{
      ...plateStyle,
      width: 320,
      height: 84,
      padding: 12,
      borderStyle: ghost ? 'dashed' : 'solid',
      background: ghost ? 'transparent' : C.panel,
    }}
  >
    <div style={{ ...monoStyle, fontSize: 11, color: C.muted }}>module 1</div>
    <div style={{ fontFamily: MONO, fontSize: 14, color, marginTop: 6, letterSpacing: '0.08em' }}>{state}</div>
  </div>
);

const Moment = ({
  label,
  detail,
  tone,
  ghost = false,
}: {
  label: string;
  detail: string;
  tone: string;
  ghost?: boolean;
}) => (
  <div
    style={{
      width: 220,
      height: 104,
      border: `1px ${ghost ? 'dashed' : 'solid'} ${C.ring}`,
      borderRadius: 'var(--osd-radius)',
      padding: 10,
      boxSizing: 'border-box',
      background: ghost ? 'transparent' : C.panel,
    }}
  >
    <div style={{ ...monoStyle, fontSize: 10, color: C.muted }}>{label}</div>
    <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
      <span style={{ width: 8, height: 8, background: tone, display: 'inline-block' }} />
      <span style={{ flex: 1, borderTop: `1px solid ${C.ring}` }} />
      <span style={{ width: 6, height: 6, border: `1px solid ${tone}`, display: 'inline-block' }} />
    </div>
    <div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 8 }}>{detail}</div>
  </div>
);

const Push: Page = () => (
  <div style={base}>
    <Head
      kicker="09 · push mid-wave"
      title="the next tick makes it true"
      lede="STAGED is the promise. The first tick carries the new frame. A refusal leaves the old program running."
    />
    <Spread
      frame={
        <Frame tag="the swap · four moments">
          <div style={{ display: 'flex', alignItems: 'center', gap: 0, padding: '44px 20px 0' }}>
            <Station n="01" title="author" detail="place nodes; the graph is the proposal" />
            <Arrow />
            <Station n="02" title="validate" detail="shape, costs, exec cycles" />
            <Arrow />
            <Station n="03" title="stage" detail="pendingJson lands; roster reads STAGED" />
            <Arrow />
            <Station n="04" title="first tick" detail="the frame moves by node identity" />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '30px 20px 0' }}>
            <Roster state="LIVE — old frame" color={C.sage} />
            <Arrow />
            <Roster state="STAGED — the promise" color="var(--osd-accent)" />
            <Arrow />
            <Roster state="LIVE — new frame" color={C.sage} ghost />
            <div style={{ ...proseStyle, fontSize: 14, color: C.muted, marginLeft: 8, maxWidth: 300 }}>
              the swap is visible in the roster before it is visible in the world
            </div>
          </div>

          <div style={{ padding: '26px 20px 0' }}>
            <div style={{ ...labelStyle, fontSize: 10 }}>the same tick, two behaviors</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 8 }}>
              <Moment label="00:59 · old frame" detail="fire · 3 ticks" tone={C.amberDeep} />
              <Arrow />
              <Moment label="00:00 · swap" detail="the next frame begins" tone="var(--osd-accent)" ghost />
              <Arrow />
              <Moment label="00:01 · new frame" detail="fire · 3 ticks, new shape" tone={C.amberDeep} />
              <div style={{ ...proseStyle, fontSize: 14, color: C.muted, marginLeft: 10, maxWidth: 300 }}>
                the fold is the only motion; a still can show the two frames, never the cascade
              </div>
            </div>
          </div>

          <div style={{ position: 'absolute', left: 20, right: 20, bottom: 44 }}>
            <div
              style={{
                border: `1px solid ${C.danger}`,
                borderRadius: 'var(--osd-radius)',
                padding: '14px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: 24,
              }}
            >
              <span style={{ ...monoStyle, fontSize: 15, color: C.danger }}>E_CYCLE — exec graph contains a loop</span>
              <span style={{ ...proseStyle, fontSize: 15, color: C.muted }}>
                the refusal stays until the next attempt; the live program keeps running
              </span>
            </div>
          </div>
          <div style={{ position: 'absolute', left: 20, bottom: 18 }}>
            <span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>
              <span style={citeStyle}>sources: 006 D3/D4; 008 D13; DESIGN.md § Components</span>
            </span>
          </div>
        </Frame>
      }
    >
      <Margin kind="system" cite="DESIGN.md § Components · § Shapes">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> Roster states tint the ring: LIVE sage, STAGED amber, IDLE
          grey. The refusal toast carries a mono code and anchors at the status rail.
        </p>
      </Margin>
      <Margin kind="game" cite="008 D13/R15; 006 D4">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> Hot-swap is the product's novelty. The player proposes; the
          server executes; the old program survives a refusal.
        </p>
        <p style={{ margin: '8px 0 0' }}>
          <Claim kind="question" /> Can the player see which node fired and which frame is live,
          or only that something changed?
        </p>
      </Margin>
      <div style={{ ...proseStyle, fontSize: 14, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
        The old page stopped at the mechanism. This one shows the moment the world changes.
      </div>
    </Spread>
    <Footer />
  </div>
);

export default Push;
