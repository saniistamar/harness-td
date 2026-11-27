import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, MONO, base, labelStyle, monoStyle, proseStyle } from '../theme';

type Row = {
  tick: string;
  wall: string;
  voice: 'BOOT' | 'SYSTEM' | 'AGENT' | 'EFFECT';
  text: string;
  cons?: string;
  danger?: boolean;
};

const ROWS: Row[] = [
  {
    tick: '0000',
    wall: '21:03:12',
    voice: 'BOOT',
    text: 'boot · world published · wave 01 · guard in force',
    cons: 'wave row announced before the first spawn · 1200 ticks · 12 marks',
  },
  {
    tick: '0421',
    wall: '21:03:33',
    voice: 'SYSTEM',
    text: 'load refused · sentry · E_TOO_LARGE',
    cons: '78,412 B / 65,536 B · guard still live',
    danger: true,
  },
  {
    tick: '0422',
    wall: '21:03:33',
    voice: 'AGENT',
    text: 'I split the rotate node; trying a smaller graph.',
  },
  {
    tick: '0437',
    wall: '21:03:34',
    voice: 'SYSTEM',
    text: 'load accepted · sentry',
    cons: 'swap at t0437 · frame restarts · target nearest',
  },
  {
    tick: '0677',
    wall: '21:03:46',
    voice: 'EFFECT',
    text: '0 leaks · 12 kills over 240t',
    cons: 'window closes at t0677 · sentry holds the ring',
  },
  {
    tick: '0918',
    wall: '21:03:58',
    voice: 'SYSTEM',
    text: 'tower death · wave 01 keeps its number',
    cons: 'field clears · integrity 100 · timeline breaks to tick 0',
    danger: true,
  },
  {
    tick: '0008',
    wall: '21:03:58',
    voice: 'AGENT',
    text: 'Rebuilt from the last accepted graph; the second run starts here.',
  },
];

const MARKS = Array.from({ length: 13 }, (_, i) => i * 100);

function Divider({ label }: { label: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '5px 0' }}>
      <span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.14em', color: 'var(--osd-accent)' }}>{label}</span>
      <span style={{ flex: 1, height: 1, background: C.ring }} />
    </div>
  );
}

// The journal is the same 1200-tick dial, unrolled: twelve marks in the left
// gutter, the death drawn as a break, and the return to tick 0 under it.
function Ruler() {
  return (
    <div style={{ width: 60, flexShrink: 0, display: 'flex', flexDirection: 'column', borderRight: `1px solid ${C.ring}` }}>
      <div style={{ height: 14, paddingLeft: 8, fontFamily: MONO, fontSize: 7.5, letterSpacing: '0.1em', color: C.muted }}>DIAL · 12</div>
      <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
        <div style={{ position: 'absolute', left: 31, top: 0, height: '76.5%', width: 1, background: C.ring }} />
        <div style={{ position: 'absolute', left: 31, top: '76.5%', bottom: 0, borderLeft: `1px dashed ${C.ringFaint}` }} />
        {MARKS.map((tick) => {
          const major = tick % 400 === 0;
          return (
            <div key={tick} style={{ position: 'absolute', left: 0, top: `${(tick / 1200) * 100}%`, display: 'flex', alignItems: 'center', transform: tick === 0 ? 'none' : tick === 1200 ? 'translateY(-100%)' : 'translateY(-50%)' }}>
              <span style={{ width: major ? 13 : 7, height: 1, background: major ? C.muted : C.ring, marginLeft: major ? 18 : 24 }} />
              {major ? (
                <span style={{ marginLeft: 4, fontFamily: MONO, fontSize: 8, color: C.muted }}>{tick === 0 ? '0' : tick}</span>
              ) : null}
            </div>
          );
        })}
        <svg width={20} height={26} viewBox="0 0 20 26" style={{ position: 'absolute', left: 22, top: '76.5%', transform: 'translateY(-50%)' }} aria-hidden>
          <path d="M10 0 L2 8 L18 14 L10 22 L14 26" fill="none" stroke={C.danger} strokeWidth={1.5} />
        </svg>
        <div style={{ position: 'absolute', left: 40, top: '79%', fontFamily: MONO, fontSize: 8, color: C.muted }}>0918</div>
        <div style={{ position: 'absolute', left: 40, top: '82%', fontFamily: MONO, fontSize: 9, color: 'var(--osd-accent)' }}>↓ 0</div>
      </div>
      <div style={{ borderTop: `1px solid ${C.ring}`, padding: '5px 0 4px 8px', fontFamily: MONO, fontSize: 8, lineHeight: 1.35, color: C.muted }}>
        <div>↩ tick 0</div>
        <div>restart #1</div>
      </div>
    </div>
  );
}

const Journal: Page = () => (
  <div style={base}>
    <Head
      kicker="06 · the journal screen"
      title="one ruler, two voices"
      lede="The same 1200-tick dial, unrolled. System rows carry what the module measured; agent prose is posted on purpose. No transcript is read."
    />
    <Spread
      frame={
        <Frame tag="SCREEN 03 — THE JOURNAL">
          <div style={{ height: '100%', boxSizing: 'border-box', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '7px 12px', display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 11, color: C.muted }}>
              <span>world · harness-td</span>
              <span>wave · 01</span>
              <span>clock · t 0437 · 00:21</span>
              <span style={{ color: 'var(--osd-accent)' }}>read-only</span>
            </div>
            <div style={{ display: 'flex', gap: 8, flex: 1, minHeight: 0 }}>
              <div style={{ flex: 1, minWidth: 0, border: `1px solid ${C.ring}`, background: C.surface, display: 'flex', minHeight: 0 }}>
                <Ruler />
                <div style={{ flex: 1, minWidth: 0, padding: '8px 12px', display: 'flex', flexDirection: 'column' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '74px 86px 66px 1fr', gap: 10, fontFamily: MONO, fontSize: 8, letterSpacing: '0.12em', color: C.muted, paddingBottom: 4 }}>
                    <span>tick</span>
                    <span>
                      <Claim kind="proposed" />wall
                    </span>
                    <span>voice</span>
                    <span>row · consequence</span>
                  </div>
                  <Divider label="WAVE 01 · ROLLED · 1200 TICKS" />
                  {ROWS.map((row, i) => {
                    const agent = row.voice === 'AGENT';
                    const effect = row.voice === 'EFFECT';
                    const danger = row.danger === true;
                    return (
                      <div key={`${row.tick}-${i}`}>
                        {i === 6 ? <Divider label="WAVE 01 · RESTART #1 · TICK 0" /> : null}
                        <div style={{ display: 'grid', gridTemplateColumns: '74px 86px 66px 1fr', gap: 10, alignItems: 'baseline', padding: '7px 0', borderTop: `1px solid ${C.ring}` }}>
                          <span style={{ fontFamily: MONO, fontSize: 11, color: danger ? C.danger : C.muted }}>t{row.tick}</span>
                          <span style={{ fontFamily: MONO, fontSize: 9, color: C.muted }}>{row.wall}</span>
                          <span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.08em', color: agent ? C.muted : danger ? C.danger : effect ? C.ivory : 'var(--osd-accent)' }}>
                            {row.voice}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ ...(agent ? proseStyle : monoStyle), fontSize: agent ? 14 : 12, color: danger ? C.danger : C.ivory }}>{row.text}</div>
                            {row.cons ? (
                              <div style={{ fontFamily: MONO, fontSize: 9.5, color: C.muted, marginTop: 2 }}>→ {row.cons}</div>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div style={{ flex: 1 }} />
                  <div style={{ ...monoStyle, fontSize: 9.5, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 6 }}>
                    tick time is the world's clock · wall time is the author's, <Claim kind="proposed" />never the world's
                  </div>
                </div>
              </div>
              <div style={{ width: 214, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: 10, flex: 1 }}>
                  <div style={labelStyle}><Claim kind="proposed" />the voices</div>
                  <div style={{ ...monoStyle, fontSize: 10, color: 'var(--osd-accent)', marginTop: 10 }}>SYSTEM</div>
                  <div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 2 }}>module rows · load accepted, load refused, tower death</div>
                  <div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 10 }}>AGENT</div>
                  <div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 2 }}>post_journal prose · short, attributable, capped</div>
                  <div style={{ ...monoStyle, fontSize: 10, color: C.danger, marginTop: 10 }}>REFUSED</div>
                  <div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 2 }}>danger in every deck · measured against the cap</div>
                  <div style={{ ...monoStyle, fontSize: 10, color: C.ivory, marginTop: 10 }}>EFFECT</div>
                  <div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 2 }}>240 t window after a swap · leaks and kills</div>
                  <div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 10, paddingTop: 8, fontFamily: MONO, fontSize: 9, color: C.muted }}>
                    12 marks · 100 ticks each · one dial
                  </div>
                </div>
                <div style={{ border: `1px solid var(--osd-accent)`, background: C.surface, padding: 10, ...monoStyle, fontSize: 10, color: C.muted }}>
                  <Claim kind="proposed" />opened from the inspector's journal panel
                </div>
              </div>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="screen" cite="harness-td-game/08; harness-td-pie · this spread">
        <Claim kind="proposed" />
        The screen is named journal. Mono rows are module facts, body rows are agent prose, and each
        fact carries the consequence it caused. Neither row type is a transcript excerpt.
      </Margin>
      <Margin kind="rule" cite="harness-td-game/08; AGENTS.md § What this is">
        <Claim kind="proposed" />
        Notes arrive through a post_journal reducer; wall-clock times are a proposed annotation, not
        world state. The warm palette carries the two voices without a new signal colour.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Journal;
