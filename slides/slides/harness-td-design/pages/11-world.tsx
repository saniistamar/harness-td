import type { Page } from '@open-slide/core';
import type { ReactNode } from 'react';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, citeStyle, labelStyle, monoStyle, plateStyle, proseStyle } from '../theme';

const Panel = ({ n, title, children }: { n: string; title: string; children: ReactNode }) => (
  <div style={{ ...plateStyle, width: 380, padding: 16, boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
    <div style={{ ...monoStyle, fontSize: 10, color: C.muted }}>{n}</div>
    <div style={{ fontFamily: DISPLAY, fontSize: 30, fontWeight: 700, marginTop: 4 }}>{title}</div>
    <div style={{ marginTop: 12, flex: 1 }}>{children}</div>
  </div>
);

const Box = ({ title, detail, accent = false }: { title: string; detail: string; accent?: boolean }) => (
  <div
    style={{
      border: `1px solid ${accent ? C.amberDim : C.ring}`,
      borderRadius: 3,
      padding: '8px 10px',
      background: accent ? 'rgba(255,190,92,0.04)' : 'transparent',
    }}
  >
    <div style={{ ...monoStyle, fontSize: 12, color: accent ? 'var(--osd-accent)' : C.ivory }}>{title}</div>
    <div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 2 }}>{detail}</div>
  </div>
);

const Down = () => <div style={{ textAlign: 'center', fontFamily: MONO, fontSize: 14, color: C.amberDeep }}>↓</div>;

const World: Page = () => (
  <div style={base}>
    <Head
      kicker="11 · the world decides"
      title="randomness is bounded; answers are queued"
      lede="The wave rolls at the boundary. Decide nodes queue a private job; the host is the only executor. When the host cannot answer, the node falls back and the world says so."
    />
    <Spread
      frame={
        <Frame tag="three mechanisms · coarse">
          <div style={{ display: 'flex', gap: 16, padding: '34px 20px 0' }}>
            <Panel n="A · the roll" title="hidden, then public">
              <div style={{ ...monoStyle, fontSize: 12, color: C.muted, lineHeight: 1.5 }}>
                private rng_secrets
                <br />
                ChaCha12 forward chain
              </div>
              <Down />
              <div style={{ display: 'flex', gap: 8 }}>
                <div style={{ ...plateStyle, width: 84, height: 54, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: DISPLAY, fontSize: 24 }}>07</div>
                <div style={{ ...plateStyle, width: 180, height: 54, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: DISPLAY, fontSize: 22, color: 'var(--osd-accent)' }}>SURGE</div>
              </div>
              <Down />
              <div style={{ ...monoStyle, fontSize: 12, color: C.muted }}>
                public spawn rows
                <br />
                kind · angle · elite stats
              </div>
              <div style={{ ...proseStyle, fontSize: 14, color: C.muted, marginTop: 16, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
                jitter ×U(0.85, 1.15) · mix ±0.1 · event ~1 in 3 · elite from wave 6.
                Elite stats roll at spawn, so the numbers stay hidden until they appear.
              </div>
            </Panel>

            <Panel n="B · the queue" title="a job, not a call">
              <Box title="decide.* — 40 ticks" detail="one pending per module; the frame holds it" />
              <Down />
              <Box title="decide_requests — private" detail="digest · state · question · requested_at · TTL 30 s" />
              <Down />
              <Box title="htd-server — sole executor" detail="claims the role; polls pending_jobs over loopback" accent />
              <Down />
              <Box title="decide_answers — public" detail="answer · source · model · value.decision" />
              <div style={{ ...proseStyle, fontSize: 14, color: C.muted, marginTop: 16, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
                The module makes no external calls. The role is a capability, not an identity.
              </div>
            </Panel>

            <Panel n="C · the fallback" title="degraded is valid">
              <div
                style={{
                  border: `1px solid ${C.danger}`,
                  color: C.danger,
                  padding: '10px 12px',
                  fontFamily: MONO,
                  fontSize: 13,
                }}
              >
                oracle degraded · fallback draws
              </div>
              <div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 12, lineHeight: 1.6 }}>
                world.oracle_degraded rises on any fallback.
                <br />
                only a jev answer clears it.
                <br />
                fallback draws from the hidden stream;
                <br />
                the entropy chain is never fed by jev output.
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                <div style={{ border: `1px solid ${C.amberDim}`, color: 'var(--osd-accent)', padding: '5px 9px', fontFamily: MONO, fontSize: 11 }}>
                  decide.noul · degraded
                </div>
                <div style={{ ...monoStyle, fontSize: 10, color: C.muted, alignSelf: 'center' }}>editor badge</div>
              </div>
              <div style={{ ...proseStyle, fontSize: 14, color: C.muted, marginTop: 16, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
                The board chip and the editor badge are one state seen from two seats.
              </div>
            </Panel>
          </div>
          <div style={{ position: 'absolute', left: 20, right: 20, bottom: 16 }}>
            <span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>
              <span style={citeStyle}>sources: 006 D1–D5, R8–R10; 008 D7; DESIGN.md § Components</span>
            </span>
          </div>
        </Frame>
      }
    >
      <Margin kind="system" cite="DESIGN.md § Components · § Do's and Don'ts">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> The degraded chip is a status plate, not a third signal. It
          reads danger because it is an error state; amber stays the gate.
        </p>
      </Margin>
      <Margin kind="game" cite="006 D2/R2 · D3/R8; 008 Current state">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> Bounds keep the scorecard meaningful: the player can plan
          against the bands without seeing the seed.
        </p>
        <p style={{ margin: '8px 0 0' }}>
          <Claim kind="question" /> Is the 30-second TTL a design value or a plumbing value? The
          deck cannot tell yet.
        </p>
      </Margin>
      <div style={{ ...monoStyle, fontSize: 11, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
        <span style={labelStyle}>note </span>three mechanisms, one page: the answer to "where does
        the world come from?"
      </div>
    </Spread>
    <Footer />
  </div>
);

export default World;
