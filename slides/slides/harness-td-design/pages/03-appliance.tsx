import type { Page } from '@open-slide/core';
import Footer from '../components/Footer';
import Head from '../components/Head';
import { C, base, headingStyle, kickerStyle, labelStyle, ledeStyle, plateStyle } from '../theme';

const Appliance: Page = () => (
  <div style={base}>
    <Head
      kicker="the appliance"
      title="one sprite runs the whole game"
      lede="A fresh sprite boots from one setup script. The browser never speaks to the database directly."
    />
    <div
      style={{
        ...plateStyle,
        height: 500,
        marginTop: 42,
        padding: 24,
        display: 'flex',
        gap: 30,
      }}
    >
      <div style={{ width: 280, paddingTop: 90 }}>
        <div style={labelStyle}>browser</div>
        <div style={{ ...headingStyle, fontSize: 40, marginTop: 14 }}>the board</div>
        <div style={{ ...ledeStyle, fontSize: 24, marginTop: 10 }}>
          spectate or override
        </div>
      </div>
      <div style={{ fontSize: 40, color: C.amberDeep, paddingTop: 110 }}>→</div>
      <div
        style={{
          flex: 1,
          border: `1px solid ${C.amberDim}`,
          borderRadius: 'var(--osd-radius)',
          padding: 24,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ ...kickerStyle, fontSize: 20 }}>the sprite — trust boundary</div>
        <div style={{ ...plateStyle, flex: 1, padding: 20 }}>
          <div style={labelStyle}>phoenix frontman</div>
          <div style={{ ...ledeStyle, fontSize: 26, marginTop: 8 }}>
            serves the SPA · proxies only /stdb
          </div>
        </div>
        <div style={{ ...plateStyle, flex: 1, padding: 20 }}>
          <div style={labelStyle}>spacetime module</div>
          <div style={{ ...ledeStyle, fontSize: 26, marginTop: 8 }}>
            world · wave · language · scorecard
          </div>
        </div>
        <div style={{ ...plateStyle, flex: 1, padding: 20 }}>
          <div style={labelStyle}>oracle runner</div>
          <div style={{ ...ledeStyle, fontSize: 26, marginTop: 8 }}>
            drains the queue · sole executor
          </div>
        </div>
      </div>
      <div style={{ fontSize: 40, color: C.amberDeep, paddingTop: 110 }}>←</div>
      <div style={{ width: 280, paddingTop: 90 }}>
        <div style={labelStyle}>coding agent</div>
        <div style={{ ...headingStyle, fontSize: 40, marginTop: 14 }}>
          push-program
        </div>
        <div style={{ ...ledeStyle, fontSize: 24, marginTop: 10 }}>
          headless proof of the same door
        </div>
      </div>
    </div>
    <p style={{ ...ledeStyle, marginTop: 24, color: C.amber }}>
      The hard barrier: sprite freedom cannot corrupt the game.
    </p>
    <Footer />
  </div>
);

export default Appliance;
