import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import { ModuleMark } from '../components/Board';
import Pie from '../components/Pie';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

function Node({ x, y, kind, title, t }: { x: number; y: number; kind: 'flow' | 'value'; title: string; t: string }) {
  return (
    <g>
      <rect x={x} y={y} width={240} height={86} rx={4} fill={C.surface} stroke={C.ring} />
      <rect x={x} y={y} width={240} height={24} rx={4} fill={kind === 'flow' ? C.flowHeader : C.valueHeader} />
      <text x={x + 10} y={y + 17} fill={C.ivory} fontFamily={MONO} fontSize={10} letterSpacing={2}>
        {kind.toUpperCase()}
      </text>
      <text x={x + 228} y={y + 17} textAnchor="end" fill="var(--osd-accent)" fontFamily={MONO} fontSize={11}>
        t {t}
      </text>
      <text x={x + 10} y={y + 56} fill={C.ivory} fontFamily={DISPLAY} fontSize={22} fontWeight={600}>
        {title}
      </text>
      <circle cx={x - 5} cy={y + 43} r={5} fill={C.ground} stroke={C.ivory} strokeWidth={2} />
      <circle cx={x + 245} cy={y + 43} r={5} fill={C.ground} stroke={C.ivory} strokeWidth={2} />
      <text x={x - 14} y={y + 47} textAnchor="end" fill={C.muted} fontFamily={MONO} fontSize={9}>in</text>
      <text x={x + 254} y={y + 47} fill={C.muted} fontFamily={MONO} fontSize={9}>out</text>
    </g>
  );
}

const LEDGER = [
  ['cycle cost', '50 ticks'],
  ['ticks / shot', '50'],
  ['bytes used', '41,204 / 65,536'],
  ['diff vs running', 'rotate retyped · +3 nodes'],
] as const;

const TRACE = [
  { tick: 't0421', wave: 'w01', module: 'sentry', result: 'load refused', note: '78,412 B / 65,536 B · guard still live', danger: true },
  { tick: 't0437', wave: 'w01', module: 'sentry', result: 'load accepted', note: 'frame restarts · target nearest', danger: false },
  { tick: 't0918', wave: 'w01', module: '—', result: 'tower death', note: 'restart from tick 0 · wave number kept', danger: true },
] as const;

const Inspector: Page = () => (
  <div style={base}>
    <Head
      kicker="05 · the inspector screen"
      title="read the author, read the world"
      lede="No editor, no gate, no controls. The board and one inspector show the live world, the program in force, and the agent's journal."
    />
    <Spread
      frame={
        <Frame tag="SCREEN 02 — THE INSPECTOR">
          <div style={{ height: '100%', boxSizing: 'border-box', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div
              style={{
                border: `1px solid ${C.ring}`,
                background: C.surface,
                padding: '7px 12px',
                display: 'flex',
                justifyContent: 'space-between',
                fontFamily: MONO,
                fontSize: 11,
                color: C.muted,
              }}
            >
              <span>world · harness-td</span>
              <span>w01</span>
              <span>clock · t 0437 · 00:21</span>
              <span style={{ color: 'var(--osd-accent)' }}>read-only · 20 Hz</span>
            </div>
            <div style={{ display: 'flex', gap: 8, flex: 1, minHeight: 0 }}>
              <div style={{ width: 190, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
                <div style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.node, minHeight: 0 }}>
                  <Pie
                    compact
                    integrity={100}
                    modules={[
                      { state: 'live', angle: -90 },
                      { state: 'staged', angle: -30 },
                      { state: 'empty', angle: 30 },
                      { state: 'empty', angle: 90 },
                    ]}
                    approach={{ bearing: 200, gap: 1.4 }}
                    enemies={[{ kind: 'fork', angle: 200, radius: 105 }]}
                  />
                </div>
                <div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: 8, ...monoStyle, fontSize: 11, color: C.muted }}>
                  <div style={labelStyle}>module roster</div>
                  {([['guard', 'LIVE', 'live'], ['sentry', 'STAGED', 'staged'], ['—', 'IDLE', 'empty']] as const).map(([name, state, mark]) => (
                    <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 6 }}>
                      <ModuleMark state={mark} size={9} />
                      <span style={{ flex: 1 }}>{name}</span>
                      <span>{state}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ flex: 1, minHeight: 0, border: `1px solid ${C.ring}`, background: C.node }}>
                  <svg viewBox="0 0 840 400" style={{ width: '100%', height: '100%' }} aria-hidden>
                    <path d="M275 74 L285 74 M535 74 L545 74" stroke={C.ivory} strokeWidth={2} fill="none" />
                    <path d="M395 158 L395 250 M655 158 L655 250" stroke={C.ring} strokeWidth={2} strokeDasharray="6 6" fill="none" />
                    <Node x={30} y={30} kind="flow" title="decide" t="40" />
                    <Node x={290} y={30} kind="flow" title="rotate +24°" t="6" />
                    <Node x={550} y={30} kind="flow" title="fire bolt" t="4" />
                    <Node x={290} y={250} kind="value" title="target" t="—" />
                    <Node x={550} y={250} kind="value" title="bearing" t="—" />
                  </svg>
                </div>
                <div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '6px 10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 8, letterSpacing: '0.12em', color: C.muted }}>
                    <span>
                      <Claim kind="proposed" />ledger
                    </span>
                    <span>sentry · w01</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8, marginTop: 4 }}>
                    {LEDGER.map(([k, v]) => (
                      <div key={k} style={{ minWidth: 0 }}>
                        <div style={{ fontFamily: MONO, fontSize: 8, letterSpacing: '0.06em', color: C.muted }}>{k}</div>
                        <div style={{ fontFamily: MONO, fontSize: 10, marginTop: 2, color: k === 'bytes used' ? C.ivory : undefined }}>{v}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '8px 12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', ...monoStyle, fontSize: 11, color: C.muted }}>
                    <span style={{ color: 'var(--osd-accent)' }}>SELECTED NODE · decide</span>
                    <span><Claim kind="proposed" />details on select</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginTop: 7 }}>
                    {[['kind', 'flow'], ['cost', '40 ticks'], ['input', 'target'], ['output', 'yes / no']].map(([k, v]) => (
                      <div key={k}>
                        <div style={{ fontFamily: MONO, fontSize: 9, color: C.muted, letterSpacing: '0.12em' }}>{k.toUpperCase()}</div>
                        <div style={{ fontFamily: DISPLAY, fontSize: 17 }}>{v}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <div style={{ border: `1px solid ${C.ring}`, padding: '5px 10px', ...monoStyle, fontSize: 10, color: C.muted }}>
                  live world · 100-tick marks · read only
                </div>
              </div>
              <div style={{ width: 236, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: 10, flex: 1 }}>
                  <div style={labelStyle}><Claim kind="proposed" />journal · latest · w01 · by tick</div>
                  {TRACE.map((entry) => (
                    <div key={entry.tick} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 7, marginTop: 7 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 9, color: C.muted }}>
                        <span>{entry.tick}</span>
                        <span>{entry.wave}</span>
                      </div>
                      <div style={{ fontFamily: MONO, fontSize: 10.5, marginTop: 2, color: entry.danger ? C.danger : 'var(--osd-accent)' }}>
                        {entry.result} · {entry.module}
                      </div>
                      <div style={{ fontFamily: MONO, fontSize: 9, marginTop: 2, color: C.muted }}>{entry.note}</div>
                    </div>
                  ))}
                </div>
                <div style={{ border: `1px solid var(--osd-accent)`, background: C.surface, padding: 10, ...monoStyle, fontSize: 11, color: C.muted }}>
                  <Claim kind="proposed" />steering lives outside this screen
                </div>
              </div>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="screen" cite="DESIGN.md § Layout; harness-td-pie · this spread">
        <Claim kind="proposed" />
        Strip, miniature, graph, ledger and journal panel replace the workspace. Palette, examples and library
        have no read-only purpose; the gate is gone.
      </Margin>
      <Margin kind="rule" cite="AGENTS.md § What this is; docs/architecture.md § The language">
        <Claim kind="settled" />Headless authoring is real. <Claim kind="proposed" />The steered pi
        agent and this inspector are proposals. No write control is drawn.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Inspector;
