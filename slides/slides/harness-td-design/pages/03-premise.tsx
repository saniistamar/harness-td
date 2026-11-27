import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { Guide, Tag } from '../components/Sketch';
import { C, DISPLAY, MONO, base, citeStyle, labelStyle, monoStyle, plateStyle, proseStyle } from '../theme';

type StationProps = {
  n: string;
  title: string;
  detail: string;
  ghost?: boolean;
};

const Station = ({ n, title, detail, ghost = false }: StationProps) => (
  <div
    style={{
      ...plateStyle,
      width: 260,
      height: 224,
      padding: 18,
      borderStyle: ghost ? 'dashed' : 'solid',
      background: ghost ? 'transparent' : C.panel,
    }}
  >
    <div style={{ fontFamily: MONO, fontSize: 12, color: C.muted, letterSpacing: '0.12em' }}>{n}</div>
    <div style={{ fontFamily: DISPLAY, fontSize: 34, fontWeight: 700, marginTop: 10, lineHeight: 1.05 }}>
      {title}
    </div>
    <div style={{ ...proseStyle, fontSize: 17, marginTop: 10, color: C.muted }}>{detail}</div>
  </div>
);

const Arrow = ({ ghost = false }: { ghost?: boolean }) => (
  <div
    style={{
      fontFamily: MONO,
      fontSize: 24,
      color: ghost ? C.ring : C.amberDeep,
      width: 26,
      textAlign: 'center',
    }}
  >
    →
  </div>
);

const Premise: Page = () => (
  <div style={base}>
    <Head
      kicker="03 · the premise"
      title="the tower is a program"
      lede="A defense module is a node program. The server validates it and hot-swaps it while the wave runs; the player never runs code locally."
    />
    <Spread
      frame={
        <Frame tag="the chain · coarse">
          <Guide x={30} y={70} length={1170} />
          <div style={{ display: 'flex', alignItems: 'center', padding: '92px 30px 0' }}>
            <Station n="01 · author" title="a graph" detail="the player or an agent writes nodes and wires" />
            <Arrow />
            <Station n="02 · artifact" title="program.json" detail="flow nodes spend ticks; value nodes stay pure" />
            <Arrow />
            <Station n="03 · door" title="push_program" detail="one public reducer for humans and agents" />
            <Arrow ghost />
            <Station n="04 · world" title="the next tick" detail="validated, staged, then carried by the frame" ghost />
          </div>
          <Tag x={30} y={34}>authoring → validation → behavior</Tag>
          <div style={{ position: 'absolute', left: 30, right: 30, top: 386 }}>
            <div style={{ ...labelStyle, fontSize: 10 }}>the same door</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 8 }}>
              <div style={{ ...plateStyle, width: 220, height: 86, padding: 12, boxSizing: 'border-box' }}>
                <div style={{ ...monoStyle, fontSize: 12, color: C.muted }}>human · editor</div>
                <div style={{ ...proseStyle, fontSize: 14, marginTop: 6 }}>writes the graph in the workspace</div>
              </div>
              <div style={{ ...plateStyle, width: 220, height: 86, padding: 12, boxSizing: 'border-box' }}>
                <div style={{ ...monoStyle, fontSize: 12, color: C.muted }}>agent · push-program.mjs</div>
                <div style={{ ...proseStyle, fontSize: 14, marginTop: 6 }}>the headless proof of the same door</div>
              </div>
              <div style={{ fontFamily: MONO, fontSize: 18, color: C.amberDeep, width: 24, textAlign: 'center' }}>→</div>
              <div style={{ ...plateStyle, width: 300, height: 86, padding: 12, boxSizing: 'border-box', borderColor: C.amberDim }}>
                <div style={{ ...monoStyle, fontSize: 12, color: 'var(--osd-accent)' }}>push_program</div>
                <div style={{ ...proseStyle, fontSize: 14, marginTop: 6 }}>one public reducer, one validation path</div>
              </div>
              <div style={{ fontFamily: MONO, fontSize: 18, color: C.amberDeep, width: 24, textAlign: 'center' }}>→</div>
              <div style={{ ...plateStyle, width: 270, height: 86, padding: 12, boxSizing: 'border-box' }}>
                <div style={{ ...monoStyle, fontSize: 12, color: C.muted }}>the same public rows</div>
                <div style={{ ...proseStyle, fontSize: 14, marginTop: 6 }}>the board cannot tell who wrote it</div>
              </div>
            </div>
          </div>
          <div
            style={{
              position: 'absolute',
              left: 30,
              right: 30,
              top: 548,
              borderLeft: '3px solid var(--osd-accent)',
              paddingLeft: 16,
              display: 'flex',
              alignItems: 'baseline',
              gap: 20,
            }}
          >
            <div style={{ fontFamily: DISPLAY, fontSize: 28, lineHeight: 1.2 }}>
              the tower runs the defense as a program — rewrite its modules to survive.
            </div>
            <span style={{ ...monoStyle, fontSize: 10, color: C.muted, marginLeft: 'auto' }}>
              008 R12
            </span>
          </div>
          <div
            style={{
              position: 'absolute',
              left: 30,
              right: 30,
              bottom: 26,
              borderTop: `1px solid ${C.ring}`,
              paddingTop: 14,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
            }}
          >
            <div style={{ ...proseStyle, fontSize: 17, color: C.muted, maxWidth: 760 }}>
              Nothing executes on the player's machine. The sprite holds the running code; the
              browser reads public rows.
            </div>
            <div style={citeStyle}>PRODUCT.md § Positioning; 008 D13</div>
          </div>
        </Frame>
      }
    >
      <Margin kind="system" cite="DESIGN.md § Overview">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> The board is the deck's paper: charcoal, ivory, one amber
          signal. A plate carries a state; a hairline carries structure.
        </p>
      </Margin>
      <Margin kind="game" cite="PRODUCT.md § Product Purpose; 006 D1">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> Within seconds, the defense you watch must read as editable
          code. The chain is the product thesis, not deployment trivia.
        </p>
        <p style={{ margin: '8px 0 0' }}>
          <Claim kind="question" /> Does the chain read in one glance, or does it need the
          sentence beside it?
        </p>
      </Margin>
      <div style={{ ...monoStyle, fontSize: 12, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
        <span style={labelStyle}>spread </span>03 / the premise
      </div>
    </Spread>
    <Footer />
  </div>
);

export default Premise;
