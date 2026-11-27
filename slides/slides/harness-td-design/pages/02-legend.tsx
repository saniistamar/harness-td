import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Head from '../components/Head';
import {
  BODY,
  C,
  DISPLAY,
  MONO,
  base,
  citeStyle,
  labelStyle,
  monoStyle,
  plateStyle,
  proseStyle,
} from '../theme';

const palette: { name: string; hex: string }[] = [
  { name: 'ground', hex: C.ground },
  { name: 'cabinet', hex: '#101318' },
  { name: 'panel', hex: C.panel },
  { name: 'surface', hex: C.surface },
  { name: 'node', hex: C.node },
  { name: 'ring', hex: C.ring },
  { name: 'ring faint', hex: C.ringFaint },
  { name: 'ivory', hex: C.ivory },
  { name: 'plate grey', hex: C.muted },
  { name: 'amber', hex: '#ffbe5c' },
  { name: 'amber deep', hex: C.amberDeep },
  { name: 'amber dim', hex: C.amberDim },
  { name: 'danger', hex: C.danger },
  { name: 'sage live', hex: C.sage },
  { name: 'flow header', hex: C.flowHeader },
  { name: 'value header', hex: C.valueHeader },
];

const Legend: Page = () => (
  <div style={base}>
    <Head
      kicker="02 · the legend"
      title="how to read these pages"
      lede="The deck cites the Board; it does not own it. Every mark says whether a line is settled, proposed, or still a question."
    />

    <div style={{ display: 'flex', gap: 26, marginTop: 30, flex: 1, minHeight: 0, alignItems: 'flex-start' }}>
      <div style={{ width: 640, ...plateStyle, padding: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <div style={{ ...labelStyle, fontSize: 12 }}>palette</div>
          <div style={citeStyle}>DESIGN.md § Colors · tokens.ts</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px 14px', marginTop: 14 }}>
          {palette.map((c) => (
            <div key={c.name} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <span
                style={{
                  width: 20,
                  height: 15,
                  background: c.hex,
                  border: `1px solid ${C.ring}`,
                  display: 'inline-block',
                }}
              />
              <span style={{ fontFamily: MONO, fontSize: 11, color: C.ivory }}>{c.name}</span>
              <span style={{ fontFamily: MONO, fontSize: 10, color: C.muted }}>{c.hex}</span>
            </div>
          ))}
        </div>
        <div style={{ ...proseStyle, marginTop: 16, borderTop: `1px solid ${C.ring}`, paddingTop: 12 }}>
          One amber signal. Danger stays the error family; sage stays program-live. The deck
          copies these values so it can draw; the source owns them.
        </div>
        <div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 14, borderTop: `1px solid ${C.ring}`, paddingTop: 10, lineHeight: 1.6 }}>
          canvas 1920 × 1080 · board 344 → 470 on this paper
          <br />
          sizes are deck-scale; the roles are the Board's
        </div>
      </div>

      <div style={{ width: 520, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ ...plateStyle, padding: 22 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div style={{ ...labelStyle, fontSize: 12 }}>type roles</div>
            <div style={citeStyle}>DESIGN.md § Typography</div>
          </div>
          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div>
              <div style={{ fontFamily: DISPLAY, fontSize: 40, fontWeight: 700, lineHeight: 1 }}>
                wave 07
              </div>
              <div style={{ ...monoStyle, fontSize: 11, color: C.muted }}>display · Saira Condensed 700</div>
            </div>
            <div>
              <div style={{ fontFamily: BODY, fontSize: 20, lineHeight: 1.4 }}>
                The defense you watch is editable code.
              </div>
              <div style={{ ...monoStyle, fontSize: 11, color: C.muted }}>body · Saira 400</div>
            </div>
            <div>
              <div style={{ ...monoStyle, fontSize: 15, color: C.ivory }}>
                E_CYCLE · 1200 ticks · 344 px
              </div>
              <div style={{ ...monoStyle, fontSize: 11, color: C.muted }}>label / data · Spline Sans Mono</div>
            </div>
          </div>
          <div style={{ ...proseStyle, fontSize: 16, marginTop: 12, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
            Canvas sizes are deck-scaled (~2.4×) from the Board's UI. The roles are the Board's.
          </div>
        </div>

        <div style={{ ...plateStyle, padding: 22 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div style={{ ...labelStyle, fontSize: 12 }}>claim marks</div>
            <div style={citeStyle}>deck notation</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
            <div style={{ ...proseStyle, fontSize: 17 }}>
              <Claim kind="settled" /> the source says it; the drawing may still be coarse
            </div>
            <div style={{ ...proseStyle, fontSize: 17 }}>
              <Claim kind="proposed" /> this deck's suggestion; the source has not ruled
            </div>
            <div style={{ ...proseStyle, fontSize: 17 }}>
              <Claim kind="question" /> named, not hidden; a later ruling waits
            </div>
          </div>
          <div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 12, borderTop: `1px solid ${C.ring}`, paddingTop: 10, lineHeight: 1.6 }}>
            <div style={{ ...labelStyle, fontSize: 10 }}>cite grammar</div>
            DESIGN.md § … · PRODUCT.md § …
            <br />
            harness-td/00N D… / R…
          </div>
        </div>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ ...plateStyle, padding: 22 }}>
          <div style={{ ...labelStyle, fontSize: 12 }}>the drawing</div>
          <div style={{ ...proseStyle, marginTop: 10 }}>
            Solid edges are what the source pins. Dashed edges are construction or a state not
            yet reached. A blank axis or a struck number is a value this deck refuses to invent.
          </div>
          <div style={{ ...proseStyle, marginTop: 12 }}>
            A frame is never a screenshot. It is a reading, drawn at the precision the claim
            needs and no more.
          </div>
        </div>
        <div style={{ ...plateStyle, padding: 22 }}>
          <div style={{ ...labelStyle, fontSize: 12 }}>deck voice — proposed</div>
          <div style={{ ...proseStyle, marginTop: 10 }}>
            Lowercase headings and Saira prose are this deck's voice. The Board's own chrome
            stays uppercase, condensed, and mono where it is mono.
          </div>
        </div>
        <div style={{ ...plateStyle, padding: 22, flex: 1 }}>
          <div style={{ ...labelStyle, fontSize: 12 }}>when a page disagrees</div>
          <div style={{ ...proseStyle, marginTop: 10 }}>
            The page is wrong. The source wins: DESIGN.md, PRODUCT.md, and the journal
            decisions named in the margin. Fix the page or supersede the decision.
          </div>
        </div>
      </div>
    </div>

    <Footer />
  </div>
);

export default Legend;
