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

const UnderLoad: Page = () => (
  <div style={base}>
    <Head
      kicker="05 · at speed"
      title="one frame, every state"
      lede="The board under load: a leak, a refusal, a degraded oracle, a staged program. One amber signal, one danger band, four competing states."
    />
    <Spread
      frame={
        <Frame tag="screen 01 — under load · still">
          <div style={{ display: 'flex', gap: 24, padding: 16 }}>
            <Arena width={700} height={670} leak flash swap modules="live" />
            <Board
              wave="07"
              clock="00:52"
              elapsed={10}
              roll="ARMORED"
              modules={[
                { id: 'module 1', state: 'LIVE' },
                { id: 'module 2', state: 'STAGED' },
                { id: 'module 3', state: 'LIVE' },
                { id: 'module 4', state: 'IDLE' },
              ]}
              integrity={38}
              resource={412}
              kills={1904}
              status="oracle degraded · fallback draws"
              degraded
              toast="E_CYCLE — exec graph contains a loop"
            />
          </div>
        </Frame>
      }
    >
      <Margin kind="system" cite="DESIGN.md § Do's and Don'ts · § Components">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> Amber stays the one signal; danger stays the error family.
          Roster states tint the ring, never a side bar. The refusal toast anchors where the
          status rail sits.
        </p>
      </Margin>
      <Margin kind="game" cite="PRODUCT.md § Principles 1 · 5">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> The world is the show, and everything shown streams from it.
          At speed, the eye must find the leak before the counter.
        </p>
        <p style={{ margin: '8px 0 0' }}>
          <Claim kind="question" /> A still cannot carry the fold. Does the state stack read, or
          does it need the before/after ghost?
        </p>
      </Margin>
      <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
        <div style={{ ...labelStyle, fontSize: 11 }}>what competes</div>
        <div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 6, lineHeight: 1.6 }}>
          leak · refusal · degraded · staged · integrity warn
          <br />
          <span style={citeStyle}>sources: 008 R6/R11; 006 D4/R9; DESIGN.md § Colors</span>
        </div>
      </div>
    </Spread>
    <Footer />
  </div>
);

export default UnderLoad;
