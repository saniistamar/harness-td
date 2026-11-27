import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, citeStyle, labelStyle, monoStyle, plateStyle, proseStyle } from '../theme';

const Card = ({
  tag,
  name,
  verdict,
  detail,
  tone,
}: {
  tag: string;
  name: string;
  verdict: string;
  detail: string;
  tone: string;
}) => (
  <div style={{ ...plateStyle, width: 540, height: 276, padding: 20, boxSizing: 'border-box' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
      <div style={{ ...monoStyle, fontSize: 11, color: C.muted }}>{tag}</div>
      <div style={{ fontFamily: MONO, fontSize: 11, color: tone, letterSpacing: '0.1em' }}>{verdict}</div>
    </div>
    <div style={{ fontFamily: DISPLAY, fontSize: 40, fontWeight: 700, marginTop: 10 }}>{name}</div>
    <div style={{ ...proseStyle, fontSize: 15, color: C.muted, marginTop: 8, maxWidth: 470 }}>{detail}</div>
    <div style={{ marginTop: 22 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>one pass</span>
        <span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>wave 1200 ticks</span>
      </div>
      <div style={{ height: 8, border: `1px solid ${C.ring}`, marginTop: 6, position: 'relative' }}>
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 6, background: tone }} />
      </div>
      <div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 6 }}>
        5 ticks — illustrative; the wave span is pinned
      </div>
    </div>
  </div>
);

const fact = (prog: string, verdict: string) => (
  <div style={{ display: 'flex', padding: '9px 0', borderBottom: `1px solid ${C.ringFaint}` }}>
    <span style={{ width: 300, ...monoStyle, fontSize: 13, color: C.ivory }}>{prog}</span>
    <span style={{ ...proseStyle, fontSize: 15, color: C.muted }}>{verdict}</span>
  </div>
);

const TwoPrograms: Page = () => (
  <div style={base}>
    <Head
      kicker="10 · two programs, one wave"
      title="why write a second program"
      lede="The scorecard runs six programs against eight situations, 3000 ticks, seed 2026. Six facts are enough to see the point."
    />
    <Spread
      frame={
        <Frame tag="the scorecard · coarse">
          <div style={{ display: 'flex', gap: 20, padding: '40px 20px 0' }}>
            <Card
              tag="A · the boot"
              name="sweeper"
              verdict="connects · cannot clear"
              detail="The shipped example connects, but it cannot hold. The first wave teaches what the program is missing."
              tone={C.amberDeep}
            />
            <Card
              tag="B · the answer"
              name="mixed shell + beam"
              verdict="holds the shield"
              detail="One beam-only guard breaks on shields. Shell plus beam holds. Two programs, one wave, different shapes."
              tone={C.sage}
            />
          </div>

          <div style={{ padding: '28px 20px 0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <div style={{ ...labelStyle, fontSize: 10 }}>the contrast contract</div>
              <div style={citeStyle}>scorecard.rs header; 008 Current state</div>
            </div>
            <div style={{ marginTop: 8 }}>
              {fact('guard · sentry', 'hold early waves')}
              {fact('hunter', 'folds under pressure')}
              {fact('spinner', 'the worst of the six')}
              {fact('sweeper', 'connects, cannot clear')}
              {fact('shield vs beam-only guard', 'the shield breaks it')}
              {fact('mixed shell + beam', 'holds the shield')}
            </div>
          </div>
        </Frame>
      }
    >
      <Margin kind="system" cite="DESIGN.md § Components · § Do's and Don'ts">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> Counters are tabular plain text; every kill pays where the eye
          already is. The scorecard obeys the same rule: numbers at rest, no chart junk.
        </p>
      </Margin>
      <Margin kind="game" cite="008 Current state; htd-spacetime/src/scorecard.rs">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> Measurement is the game's soul: six programs, eight
          situations, a fixed seed. The contrast is the design, not a balance table.
        </p>
        <p style={{ margin: '8px 0 0' }}>
          <Claim kind="question" /> If one program is optimal in every situation, the second is
          decoration. The scorecard says otherwise; the deck cannot prove it alone.
        </p>
      </Margin>
      <div style={{ ...monoStyle, fontSize: 11, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
        <span style={labelStyle}>demo data </span>the 5-tick pass is illustrative from 08; the
        contrast facts are settled.
      </div>
    </Spread>
    <Footer />
  </div>
);

export default TwoPrograms;
