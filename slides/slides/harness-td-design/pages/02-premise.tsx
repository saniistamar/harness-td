import type { Page } from '@open-slide/core';
import Footer from '../components/Footer';
import Head from '../components/Head';
import { C, base, headingStyle, labelStyle, ledeStyle, plateStyle } from '../theme';

const Premise: Page = () => (
  <div style={base}>
    <Head
      kicker="the premise"
      title="the tower is a program"
      lede="Each defense module is a visual node program. The server validates it, then hot-swaps it while the wave runs."
    />
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 30,
        marginTop: 70,
      }}
    >
      <div style={{ ...plateStyle, width: 360, height: 210, padding: 26 }}>
        <div style={labelStyle}>
          player / agent
        </div>
        <div style={{ ...headingStyle, fontSize: 44, marginTop: 22 }}>writes</div>
        <div style={{ ...ledeStyle, fontSize: 24, marginTop: 10 }}>
          a graph, not a binary
        </div>
      </div>
      <div style={{ fontSize: 44, color: C.amberDeep }}>→</div>
      <div style={{ ...plateStyle, width: 380, height: 210, padding: 26 }}>
        <div style={labelStyle}>
          program.json
        </div>
        <div style={{ ...headingStyle, fontSize: 44, marginTop: 22 }}>
          flow + value nodes
        </div>
        <div style={{ ...ledeStyle, fontSize: 24, marginTop: 10 }}>
          costed, validated, hot-swapped
        </div>
      </div>
      <div style={{ fontSize: 44, color: C.amberDeep }}>→</div>
      <div style={{ ...plateStyle, width: 380, height: 210, padding: 26 }}>
        <div style={labelStyle}>
          public api
        </div>
        <div style={{ ...headingStyle, fontSize: 44, marginTop: 22 }}>
          push_program
        </div>
        <div style={{ ...ledeStyle, fontSize: 24, marginTop: 10 }}>
          same door as the SPA
        </div>
      </div>
      <div style={{ fontSize: 44, color: C.amberDeep }}>→</div>
      <div style={{ ...plateStyle, width: 320, height: 210, padding: 26 }}>
        <div style={labelStyle}>
          live world
        </div>
        <div style={{ ...headingStyle, fontSize: 44, marginTop: 22, textTransform: 'none' }}>
          rows at 20 Hz
        </div>
        <div style={{ ...ledeStyle, fontSize: 24, marginTop: 10 }}>
          the show is the defense
        </div>
      </div>
    </div>
    <p style={{ ...ledeStyle, marginTop: 66, color: C.amber }}>
      No runner sits on the player's machine. The running code stays on the
      sprite.
    </p>
    <Footer />
  </div>
);

export default Premise;
