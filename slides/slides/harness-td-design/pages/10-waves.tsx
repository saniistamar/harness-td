import type { Page } from '@open-slide/core';
import Cell from '../components/Cell';
import Footer from '../components/Footer';
import Head from '../components/Head';
import { C, base, headingStyle, labelStyle, ledeStyle, plateStyle } from '../theme';

const Waves: Page = () => (
  <div style={base}>
    <Head
      kicker="hidden randomness"
      title="the wave rolls when it arrives"
      lede="A keyed chain feeds the world. Boundary rolls are announced; elite stats stay hidden until the spawn row appears."
    />
    <div style={{ display: 'flex', gap: 24, height: 520, marginTop: 58 }}>
      <div style={{ ...plateStyle, width: 520, padding: 26 }}>
        <div style={labelStyle}>private — rng_secrets</div>
        <div style={{ ...headingStyle, fontSize: 40, marginTop: 20 }}>
          ChaCha12 forward chain
        </div>
        <div style={{ ...ledeStyle, fontSize: 23, marginTop: 16 }}>
          the seed advances after every observable draw of the tick
        </div>
        <div style={{ fontSize: 38, color: C.amberDeep, marginTop: 18 }}>↓</div>
        <div style={{ ...labelStyle, marginTop: 8 }}>public — spawn rows</div>
        <div style={{ ...ledeStyle, fontSize: 23, marginTop: 8 }}>
          kind · angle · elite stats · wave modifier
        </div>
        <div style={{ ...labelStyle, marginTop: 24 }}>
          no path back from rows to seed
        </div>
      </div>
      <div style={{ ...plateStyle, flex: 1, padding: 30 }}>
        <div style={labelStyle}>boundary announcement</div>
        <div style={{ display: 'flex', gap: 12, marginTop: 24 }}>
          <Cell value="07" size={96} width={132} amber />
          <Cell value="SURGE" size={96} width={300} amber />
        </div>
        <div style={{ ...ledeStyle, fontSize: 27, marginTop: 30 }}>
          pacing jitter · mix wobble · named event · elite chance
        </div>
        <div
          style={{
            borderTop: `1px solid ${C.ring}`,
            marginTop: 30,
            paddingTop: 24,
            ...ledeStyle,
            fontSize: 25,
          }}
        >
          hidden until it happens, public after. Bounds keep the scorecard
          meaningful; the panel owns the feel.
        </div>
      </div>
    </div>
    <Footer />
  </div>
);

export default Waves;
