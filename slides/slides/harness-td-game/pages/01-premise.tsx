import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const DASHES = ['integrity', 'resource', 'income/min', 'kills', 'highest', 'restarts'] as const;

const BEATS = [
  {
    n: 'a',
    tick: 'before t0001',
    title: 'no world',
    note: 'every cell renders a dash until a world row exists',
    rowTag: 'no rows · no tick',
    row: '—',
  },
  {
    n: 'b',
    tick: 't0001',
    title: 'boot in force',
    note: 'one program runs; it connects but cannot clear',
    rowTag: 'SYSTEM',
    row: 'boot program in force · no author load yet',
  },
  {
    n: 'c',
    tick: 't0437',
    title: 'first load accepted',
    note: 'after one refusal, the module is marked; the world keeps its tick',
    rowTag: 'SYSTEM',
    row: 'load accepted · sentry · frame restarts, target nearest',
  },
] as const;

function DashBoard() {
  return (
    <div style={{ border: `1px solid ${C.ring}`, background: C.node, padding: '12px 14px', height: '100%', boxSizing: 'border-box' }}>
      <div style={{ ...monoStyle, fontSize: 9, color: C.muted, letterSpacing: '0.12em', textTransform: 'uppercase' }}>board · no world</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 10 }}>
        {DASHES.map((name) => (
          <div key={name} style={{ display: 'flex', justifyContent: 'space-between', ...monoStyle, fontSize: 11, color: C.muted }}>
            <span>{name}</span>
            <span style={{ color: C.ivory }}>—</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function BeatField({ loaded }: { loaded: boolean }) {
  const enemy = (x: number, y: number, danger = false) => (
    <path
      key={`${x}-${y}`}
      d={`M${x} ${y - 7} L${x + 7} ${y + 5} L${x - 7} ${y + 5} Z`}
      fill="none"
      stroke={danger ? C.danger : C.ivory}
      strokeWidth={1.5}
    />
  );
  return (
    <svg viewBox="0 0 280 250" style={{ width: '100%', height: '100%' }} aria-hidden>
      <circle cx={140} cy={126} r={96} fill="none" stroke={C.ring} strokeDasharray="4 7" />
      <rect x={132} y={118} width={16} height={16} fill={C.surface} stroke={C.ivory} strokeWidth={1.6} />
      <rect x={132} y={62} width={13} height={13} fill="none" stroke={C.ivory} strokeWidth={1.5} />
      <text x={140} y={53} textAnchor="middle" fill={C.muted} fontFamily={MONO} fontSize={8} letterSpacing={1.2}>BOOT</text>
      {loaded ? (
        <>
          <rect x={78} y={142} width={14} height={14} fill="none" stroke="var(--osd-accent)" strokeWidth={2} />
          <text x={85} y={171} textAnchor="middle" fill="var(--osd-accent)" fontFamily={MONO} fontSize={8} letterSpacing={1.2}>LOADED</text>
        </>
      ) : null}
      {enemy(58, 86)}
      {enemy(226, 92)}
      {enemy(152, 142, !loaded)}
      {loaded ? null : (
        <>
          <line x1={196} y1={136} x2={164} y2={132} stroke={C.danger} strokeDasharray="2 3" />
          <text x={212} y={140} textAnchor="middle" fill={C.danger} fontFamily={MONO} fontSize={9} letterSpacing={1.4}>LEAK</text>
        </>
      )}
    </svg>
  );
}

const Premise: Page = () => (
  <div style={base}>
    <Head
      kicker="01 · premise"
      title="the tower is a program"
      lede="The agent writes programs through the public API. The browser watches the world and reads the journal."
    />
    <Spread
      frame={
        <Frame tag="MECHANISM 01 — MINUTE ONE">
          <div style={{ padding: '16px 18px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
              <span style={{ ...labelStyle, fontSize: 12 }}>minute one · three beats</span>
              <span style={{ ...monoStyle, fontSize: 11, color: C.muted }}>a world row is the first witness</span>
            </div>
            <div style={{ display: 'flex', gap: 14, flex: 1, minHeight: 0 }}>
              {BEATS.map((beat) => (
                <div
                  key={beat.n}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    border: `1px solid ${C.ring}`,
                    borderRadius: 'var(--osd-radius)',
                    background: C.surface,
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 9,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ ...monoStyle, fontSize: 11, color: 'var(--osd-accent)', letterSpacing: '0.12em' }}>{beat.n}</span>
                    <span style={{ ...monoStyle, fontSize: 10, color: C.muted, textAlign: 'right' }}>{beat.tick}</span>
                  </div>
                  <div style={{ fontFamily: DISPLAY, fontSize: 25, fontWeight: 600, lineHeight: 1.1 }}>{beat.title}</div>
                  <div style={{ ...monoStyle, fontSize: 11, color: C.muted, minHeight: 32 }}>{beat.note}</div>
                  <div style={{ flex: 1, minHeight: 0 }}>
                    {beat.n === 'a' ? <DashBoard /> : <BeatField loaded={beat.n === 'c'} />}
                  </div>
                  <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
                    <div style={{ ...monoStyle, fontSize: 9, color: C.muted, letterSpacing: '0.1em' }}>{beat.rowTag}</div>
                    <div style={{ ...monoStyle, fontSize: 11, color: beat.n === 'a' ? C.muted : C.ivory, marginTop: 3 }}>{beat.row}</div>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 9, display: 'flex', gap: 8, alignItems: 'baseline', ...monoStyle, fontSize: 11, color: C.muted }}>
              <Claim kind="proposed" />
              <span>the three-beat arrival staging is proposed; the rows use the module's own vocabulary, no new row kinds</span>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="rule" cite="harness-td-game · this spread">
        <Claim kind="proposed" />
        The new story: a visitor watches the defense and sees the agent's hand in it. Steering stays
        outside the browser.
      </Margin>
      <Margin kind="source" cite="AGENTS.md § The hard barrier">
        <Claim kind="settled" />
        The authoritative game is the SpacetimeDB module in the appliance. A sprite may change
        freely; it cannot corrupt the game. The only path in is the frontman's allowlisted proxy.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Premise;
