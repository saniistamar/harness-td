import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, MONO, base, labelStyle, monoStyle } from '../theme';

const SITUATIONS = ['stream', 'rush', 'tanks', 'shield', 'orbit', 'mixed', 'degraded', 'late'];
const PROGRAMS = ['guard', 'sentry', 'hunter', 'spinner', 'sweeper', 'mixed'];
const MARKS = [
  ['hold', 'hold', 'hold', 'fold', 'hold', 'hold', 'hold', 'partial'],
  ['hold', 'hold', 'hold', 'fold', 'hold', 'hold', 'partial', 'partial'],
  ['hold', 'fold', 'partial', 'fold', 'fold', 'partial', 'fold', 'worst'],
  ['fold', 'fold', 'worst', 'fold', 'worst', 'fold', 'worst', 'worst'],
  ['partial', 'worst', 'partial', 'worst', 'partial', 'partial', 'worst', 'worst'],
  ['hold', 'hold', 'hold', 'hold', 'hold', 'hold', 'partial', 'partial'],
] as const;

const SCORE = [
  ['ticks to clear', '2,730'],
  ['leaks', '3'],
  ['shots / hits', '131 / 88'],
  ['credits earned / spent', '190 / 110'],
  ['bytes in force', '41,204'],
  ['load count', '6'],
  ['idle ticks', '41'],
] as const;

const ATTEMPTS = [4, 7, 6, 11, 9, 14, 12, 12] as const;

const glyph = (m: string) => (m === 'hold' ? '■' : m === 'partial' ? '◐' : m === 'fold' ? '×' : '□');
const tone = (m: string) => (m === 'hold' ? 'var(--osd-accent)' : m === 'partial' ? C.muted : C.danger);

const Scorecard: Page = () => (
  <div style={base}>
    <Head
      kicker="11 · the comparison"
      title="six programs, eight situations"
      lede="A pinned test harness, not a live match: 3000 ticks, seed 2026, waves and health disabled."
    />
    <Spread
      frame={
        <Frame tag="MECHANISM 11 — THE SCORECARD">
          <div style={{ padding: '20px 24px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={labelStyle}>par · bounds, not exact zeros</span>
              <span style={{ ...monoStyle, fontSize: 12, color: C.muted }}>ScenarioRow · spawned / killed / leaked / shots / hits</span>
            </div>
            <div style={{ flex: 1, marginTop: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '108px repeat(8, 1fr)', gap: 4 }}>
                <span />
                {SITUATIONS.map((s) => (
                  <span key={s} style={{ fontFamily: MONO, fontSize: 10, color: C.muted, textAlign: 'center' }}>{s}</span>
                ))}
                {PROGRAMS.map((p, row) => (
                  <div key={p} style={{ display: 'contents' }}>
                    <span style={{ fontFamily: MONO, fontSize: 12, color: C.ivory, alignSelf: 'center' }}>{p}</span>
                    {MARKS[row].map((m, col) => (
                      <span key={col} style={{ fontFamily: MONO, fontSize: 20, lineHeight: 2.7, color: tone(m), textAlign: 'center', background: C.surface, border: `1px solid ${C.ring}` }}>{glyph(m)}</span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
            <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 10, display: 'flex', gap: 22, ...monoStyle, fontSize: 12, color: C.muted }}>
              <span>■ holds</span><span>◐ partial</span><span>× folds</span><span>□ worst</span>
            </div>
            <div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 10, paddingTop: 10, display: 'flex', gap: 16 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ ...labelStyle, fontSize: 10 }}>post-wave score · proposed</span>
                  <Claim kind="proposed" />
                  <span style={{ ...monoStyle, fontSize: 10, color: C.muted, marginLeft: 'auto' }}>the matrix above is par</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '7px 12px', marginTop: 8 }}>
                  {SCORE.map(([label, value]) => (
                    <div key={label}>
                      <div style={{ ...monoStyle, fontSize: 9, color: C.muted }}>{label}</div>
                      <div style={{ ...monoStyle, fontSize: 14, color: C.ivory }}>{value}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ width: 340, borderLeft: `1px solid ${C.ring}`, paddingLeft: 14, display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 66px 66px', ...monoStyle, fontSize: 9, color: C.muted }}>
                  <span>this attempt vs personal best</span>
                  <span style={{ textAlign: 'right' }}>attempt</span>
                  <span style={{ textAlign: 'right' }}>best</span>
                </div>
                {[
                  ['ticks', '2,730', '2,610'],
                  ['kills', '12', '17'],
                  ['leaks', '3', '1'],
                ].map(([label, attempt, best]) => (
                  <div key={label} style={{ display: 'grid', gridTemplateColumns: '1fr 66px 66px', ...monoStyle, fontSize: 12 }}>
                    <span style={{ color: C.muted }}>{label}</span>
                    <span style={{ textAlign: 'right', color: C.ivory }}>{attempt}</span>
                    <span style={{ textAlign: 'right', color: 'var(--osd-accent)' }}>{best}</span>
                  </div>
                ))}
                <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 38, marginTop: 3 }}>
                  {ATTEMPTS.map((v, i) => (
                    <span
                      key={i}
                      style={{
                        flex: 1,
                        height: `${Math.round((v / 17) * 100)}%`,
                        background: i === ATTEMPTS.length - 1 ? 'var(--osd-accent)' : C.ring,
                      }}
                    />
                  ))}
                </div>
                <div style={{ ...monoStyle, fontSize: 9, color: C.muted }}>last 8 attempts · bar = kills · your history only</div>
              </div>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="rule" cite="scorecard.rs:1-60; world.rs:1327-1356">
        <Claim kind="settled" />
        The contract is contrasts: guard and sentry hold early streams and tanks, hunter folds under
        rush, spinner is worst, boot connects but cannot clear, a shield breaks beam-only guard.
      </Margin>
      <Margin kind="source" cite="docs/architecture.md § scorecard; htd-web/src/message.ts:68-97">
        <Claim kind="settled" />
        Shots, hits, accuracy and first kill exist only here. The live client never subscribes to
        them; impact effects are synthesized from rows and timing. The proposed post-wave panel
        would need those readings published as rows of its own.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Scorecard;
