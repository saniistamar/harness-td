import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, citeStyle, labelStyle, monoStyle, plateStyle, proseStyle } from '../theme';

const Snapshot = ({
  tag,
  status,
  tone,
  paused,
}: {
  tag: string;
  status: string;
  tone: string;
  paused?: boolean;
}) => (
  <div style={{ ...plateStyle, width: 560, height: 400, padding: 20, boxSizing: 'border-box' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
      <div style={{ ...monoStyle, fontSize: 11, color: C.muted }}>{tag}</div>
      <div style={{ ...monoStyle, fontSize: 12, color: tone, letterSpacing: '0.1em' }}>{status}</div>
    </div>
    <div style={{ fontFamily: DISPLAY, fontSize: 34, marginTop: 10 }}>wave 03 · 00:12</div>
    <div
      style={{
        marginTop: 18,
        border: `1px ${paused ? 'dashed' : 'solid'} ${C.ring}`,
        padding: 14,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ ...monoStyle, fontSize: 12, color: C.muted }}>integrity</span>
        <span style={{ fontFamily: MONO, fontSize: 14 }}>71</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
        <span style={{ ...monoStyle, fontSize: 12, color: C.muted }}>resource</span>
        <span style={{ fontFamily: MONO, fontSize: 14 }}>240</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
        <span style={{ ...monoStyle, fontSize: 12, color: C.muted }}>kills</span>
        <span style={{ fontFamily: MONO, fontSize: 14 }}>312</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
        <span style={{ ...monoStyle, fontSize: 12, color: C.muted }}>clock</span>
        <span style={{ fontFamily: MONO, fontSize: 14 }}>00:12</span>
      </div>
    </div>
    <div style={{ ...proseStyle, fontSize: 15, color: C.muted, marginTop: 16 }}>
      {paused
        ? 'Nothing moved. The world freezes when the last client leaves; the same clock, the same rows.'
        : 'The wave is running. The Board is the only surface with news.'}
    </div>
    <div
      style={{
        marginTop: 16,
        border: `1px solid ${paused ? C.ring : C.amberDim}`,
        color: paused ? C.muted : 'var(--osd-accent)',
        padding: '7px 10px',
        textAlign: 'center',
        fontFamily: MONO,
        fontSize: 12,
        letterSpacing: '0.12em',
      }}
    >
      {paused ? 'world paused' : 'world running'}
    </div>
  </div>
);

const Return: Page = () => (
  <div style={base}>
    <Head
      kicker="13 · return"
      title="what greets you after ten minutes"
      lede="The world freezes when unwatched. The incremental label promises growth; this one promises a held line."
    />
    <Spread
      frame={
        <Frame tag="the return · two snapshots">
          <div style={{ display: 'flex', gap: 20, padding: '40px 20px 0' }}>
            <Snapshot tag="leave · 00:00" status="running" tone={C.sage} />
            <Snapshot tag="return · 10:00" status="paused" tone={C.muted} paused />
          </div>
          <div
            style={{
              position: 'absolute',
              left: 20,
              right: 20,
              top: 476,
              display: 'flex',
              alignItems: 'center',
              gap: 14,
            }}
          >
            <span style={{ ...monoStyle, fontSize: 11, color: C.muted }}>00:00 leave</span>
            <span style={{ flex: 1, borderTop: `1px dashed ${C.ring}` }} />
            <span style={{ ...monoStyle, fontSize: 11, color: C.muted }}>nothing moves</span>
            <span style={{ flex: 1, borderTop: `1px dashed ${C.ring}` }} />
            <span style={{ ...monoStyle, fontSize: 11, color: C.muted }}>10:00 return</span>
          </div>
          <div
            style={{
              position: 'absolute',
              left: 20,
              right: 20,
              bottom: 22,
              borderTop: `1px solid ${C.ring}`,
              paddingTop: 12,
              display: 'flex',
              alignItems: 'baseline',
              gap: 18,
            }}
          >
            <Claim kind="question" />
            <span style={{ ...proseStyle, fontSize: 18 }}>
              Is "the world waits for you" the promise, or is the frozen world the hole the label
              hides?
            </span>
            <span style={{ ...monoStyle, fontSize: 10, color: C.muted, marginLeft: 'auto' }}>
              <span style={citeStyle}>PRODUCT.md § Operating Context; 008 D8</span>
            </span>
          </div>
        </Frame>
      }
    >
      <Margin kind="system" cite="DESIGN.md § Components · § Layout">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> Paused is a status, not an error. The plate says it in mono;
          danger stays reserved for integrity.
        </p>
      </Margin>
      <Margin kind="game" cite="PRODUCT.md § Users · § Operating Context; 008 D8">
        <p style={{ margin: 0 }}>
          <Claim kind="settled" /> Attended time is the current design: the world runs while a
          client watches. Returning is not rewarded with change.
        </p>
        <p style={{ margin: '8px 0 0' }}>
          <Claim kind="question" /> The genre label sets an expectation. Drop the label, reward
          the return, or own the frozen world?
        </p>
      </Margin>
      <div style={{ ...proseStyle, fontSize: 14, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
        This spread is a question, not a spec. It is the one the old deck left out entirely.
      </div>
    </Spread>
    <Footer />
  </div>
);

export default Return;
