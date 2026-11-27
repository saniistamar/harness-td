import type { Page } from '@open-slide/core';
import Arena from '../components/Arena';
import Board from '../components/Board';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, base, citeStyle, labelStyle, monoStyle } from '../theme';

const Variant = ({ label, active }: { label: string; active?: boolean }) => (
  <div style={{ width: 136 }}>
    <div
      style={{
        width: 136,
        height: 76,
        border: `1px ${active ? 'solid' : 'dashed'} ${active ? 'var(--osd-accent)' : C.ring}`,
        borderRadius: 3,
        padding: 6,
        display: 'flex',
        gap: 6,
      }}
    >
      <div style={{ flex: 1, border: `1px solid ${C.ringFaint}`, borderRadius: 2 }} />
      <div style={{ width: 34, border: `1px solid ${C.ringFaint}`, borderRadius: 2, background: active ? C.surface : 'transparent' }} />
    </div>
    <div style={{ ...monoStyle, fontSize: 11, color: active ? 'var(--osd-accent)' : C.muted, marginTop: 5 }}>
      {label}
    </div>
  </div>
);

const Arrive: Page = () => (
  <div style={base}>
    <Head
      kicker="04 · arrive"
      title="the board at minute one"
      lede="No login, no click first. The arena leads; the board announces. This is the first ten seconds."
    />
    <Spread
      frame={
        <Frame tag="screen 01 — spectate · coarse">
          <div style={{ display: 'flex', gap: 24, padding: 16 }}>
            <Arena width={700} height={670} modules="boot" />
            <Board
              wave="01"
              clock="00:07"
              elapsed={1}
              roll="—"
              modules={[
                { id: 'module 1', state: 'LIVE' },
                { id: 'module 2', state: '—' },
              ]}
              integrity={100}
              resource={30}
              kills={0}
              status="connected · 20 Hz"
            />
          </div>
        </Frame>
      }
    >
      <Margin kind="system" cite="DESIGN.md § Layout · § Components">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> Stage flex plus a fixed 344 board. The clock carries twelve
          hairline ticks per wave; the last three run hot. Integrity alone takes the warn and
          danger bands.
        </p>
      </Margin>
      <Margin kind="game" cite="PRODUCT.md § Users · § Principles 1">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> The spectator judges in seconds that the show is a game. The
          arena leads; the board announces.
        </p>
        <p style={{ margin: '8px 0 0' }}>
          <Claim kind="question" /> Minute one: a world, or a dashboard with a world beside it?
        </p>
      </Margin>
      <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
        <div style={{ ...labelStyle, fontSize: 11 }}>three rough placements</div>
        <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
          <Variant label="a · board right — kept" active />
          <Variant label="b · board under" />
          <Variant label="c · board overlay" />
        </div>
        <div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 6 }}>
          <span style={citeStyle}>why: PRODUCT.md § Principles 1</span>
        </div>
      </div>
    </Spread>
    <Footer />
  </div>
);

export default Arrive;
