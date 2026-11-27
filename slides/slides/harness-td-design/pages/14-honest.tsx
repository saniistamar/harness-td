import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, citeStyle, labelStyle, monoStyle, plateStyle, proseStyle } from '../theme';

const Box = ({ title, detail }: { title: string; detail: string }) => (
  <div style={{ ...plateStyle, width: 320, height: 118, padding: 14, boxSizing: 'border-box' }}>
    <div style={{ fontFamily: DISPLAY, fontSize: 24, fontWeight: 700 }}>{title}</div>
    <div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 6, lineHeight: 1.5 }}>{detail}</div>
  </div>
);

const Arrow = () => <div style={{ fontFamily: MONO, fontSize: 18, color: C.amberDeep, width: 28, textAlign: 'center' }}>→</div>;

const row = (name: string, surface: string, cadence: string) => (
  <div key={name} style={{ display: 'flex', padding: '10px 0', borderBottom: `1px solid ${C.ringFaint}`, alignItems: 'baseline' }}>
    <span style={{ width: 320, fontFamily: MONO, fontSize: 13, color: C.ivory }}>{name}</span>
    <span style={{ width: 540, ...proseStyle, fontSize: 15, color: C.muted }}>{surface}</span>
    <span style={{ fontFamily: MONO, fontSize: 11, color: C.muted }}>{cadence}</span>
  </div>
);

const Honest: Page = () => (
  <div style={base}>
    <Head
      kicker="14 · how the show stays honest"
      title="one sprite, one public door"
      lede="The browser never speaks to the database. The module proposes; the server executes; every surface reads a public row."
    />
    <Spread
      frame={
        <Frame tag="the boundary · coarse">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, padding: '40px 20px 0' }}>
            <Box title="the board" detail="spectate · override · no direct database call" />
            <Arrow />
            <Box title="phoenix frontman" detail="serves the SPA · proxies only /stdb" />
            <Arrow />
            <Box title="spacetime module" detail="world · wave · language · scorecard" />
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
            <div style={{ ...plateStyle, width: 420, padding: 10, borderStyle: 'dashed' }}>
              <div style={{ ...monoStyle, fontSize: 11, color: C.muted }}>
                htd-server · oracle runner — claims the role, drains the queue, sole executor
              </div>
            </div>
          </div>

          <div style={{ padding: '26px 24px 0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <div style={{ ...labelStyle, fontSize: 10 }}>the row map</div>
              <div style={citeStyle}>DESIGN.md § Overview; 002; 006</div>
            </div>
            <div style={{ marginTop: 6 }}>
              {row('world', 'integrity · resource · kills · degradation', '20 Hz')}
              {row('wave_states', 'wave number · clock · roll announcement', 'boundary')}
              {row('modules', 'LIVE · STAGED · IDLE roster', 'on push')}
              {row('enemies · projectiles', 'the arena canvas, interpolated', '20 Hz')}
              {row('decide_answers', 'value.decision · source · model', 'on answer')}
            </div>
          </div>
          <div style={{ position: 'absolute', left: 24, right: 24, bottom: 16, borderTop: `1px solid ${C.ring}`, paddingTop: 8, display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>
              same door: scripts/push-program.mjs — 11/11 headless assertions
            </span>
            <span style={citeStyle}>PRODUCT.md § Evidence on Hand</span>
          </div>
        </Frame>
      }
    >
      <Margin kind="system" cite="DESIGN.md § Overview · § Components">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> The board is the announcer, not the world. It reads rows and
          folds announcements; it never owns a fact.
        </p>
      </Margin>
      <Margin kind="game" cite="PRODUCT.md § Positioning · § Principles 3, 5; 002">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> Server authority is the differentiator: the player can only
          propose. Agents use the same public door.
        </p>
        <p style={{ margin: '8px 0 0' }}>
          <Claim kind="question" /> How much topology belongs in a sketchbook? This page is the
          thread, not a chapter.
        </p>
      </Margin>
      <div style={{ ...proseStyle, fontSize: 14, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
        The old appliance and row pages merged here. One spread carries the trust story.
      </div>
    </Spread>
    <Footer />
  </div>
);

export default Honest;
