import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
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

const Editor: Page = () => (
  <div style={base}>
    <Head
      kicker="05 · the editor screen"
      title="the whole workspace"
      lede="Strip, miniature, graph, shelf and status in one view. Nodes show ports and right-anchored tick costs; hover hints and a details panel are proposed."
    />
    <Spread
      frame={
        <Frame tag="SCREEN 02 — THE WORKSPACE">
          <div style={{ height: '100%', boxSizing: 'border-box', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '7px 12px', display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 11, color: C.muted }}>
              <span>harness-td · program: guard</span>
              <span>close override</span>
              <span>connected · 20 Hz</span>
            </div>
            <div style={{ display: 'flex', gap: 8, flex: 1, minHeight: 0 }}>
              <div style={{ width: 200, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
                <div style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.node, minHeight: 0 }}>
                  <Pie compact integrity={100} enemies={[{ kind: 'fork', angle: 200, radius: 105 }]} />
                </div>
                <div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: 8, ...monoStyle, fontSize: 11, color: C.muted }}>
                  <div>place at click · auto · remove</div>
                  <div style={{ marginTop: 4 }}>guard LIVE · sentry STAGED</div>
                </div>
              </div>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ flex: 1, minHeight: 0, position: 'relative', border: `1px solid ${C.ring}`, background: C.node }}>
                  <svg viewBox="0 0 840 400" style={{ width: '100%', height: '100%' }} aria-hidden>
                    <path d="M275 74 L285 74 M535 74 L545 74" stroke={C.ivory} strokeWidth={2} fill="none" />
                    <path d="M395 158 L395 250 M655 158 L655 250" stroke={C.ring} strokeWidth={2} strokeDasharray="6 6" fill="none" />
                    <Node x={30} y={30} kind="flow" title="decide" t="40" />
                    <Node x={290} y={30} kind="flow" title="rotate +24°" t="6" />
                    <Node x={550} y={30} kind="flow" title="fire bolt" t="4" />
                    <Node x={290} y={250} kind="value" title="target" t="—" />
                    <Node x={550} y={250} kind="value" title="bearing" t="—" />
                  </svg>
                  <div
                    style={{
                      position: 'absolute', left: 190, top: 112, width: 250,
                      border: `1px solid var(--osd-accent)`, background: C.surface, padding: '8px 10px',
                      fontFamily: MONO, fontSize: 11, color: C.muted,
                    }}
                  >
                    <div style={{ color: 'var(--osd-accent)' }}>FLOW · decide</div>
                    <div style={{ marginTop: 4 }}>t 40 · in: target · out: yes / no</div>
                  </div>
                </div>
                <div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '8px 12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', ...monoStyle, fontSize: 11, color: C.muted }}>
                    <span style={{ color: 'var(--osd-accent)' }}>SELECTED NODE · decide</span>
                    <span><Claim kind="proposed" />details panel</span>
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
                  ready · frame 0 · target nearest
                </div>
              </div>
              <div style={{ width: 190, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {[
                  ['PALETTE', 'flow · rotate · fire · decide\nvalue · target · bearing'],
                  ['EXAMPLES', 'guard · sentry · sweeper'],
                  ['LIBRARY', 'saved programs · none yet'],
                ].map(([title, body]) => (
                  <div key={title} style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: 10, flex: 1 }}>
                    <div style={labelStyle}>{title}</div>
                    <div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 6, whiteSpace: 'pre-line' }}>{body}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="screen" cite="DESIGN.md § Workspace; 008 D13">
        The workspace is strip / miniature and arena rail / graph and status / shelf. The miniature
        keeps the arena's glyph contract; the graph takes the largest area.
      </Margin>
      <Margin kind="skin" cite="harness-td-pie · this spread">
        <Claim kind="proposed" />
        Port handles, the right-anchored `t` value, the hover hint and the selected-node panel are
        sketch proposals, not shipped editor behavior.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default Editor;
