import type { Page } from '@open-slide/core';
import Cell from '../components/Cell';
import Footer from '../components/Footer';
import Head from '../components/Head';
import { C, base, kickerStyle, ledeStyle, plateStyle } from '../theme';

const Grammar: Page = () => (
  <div style={base}>
    <Head
      kicker="the board's grammar"
      title="one fold means one change"
      lede="A split-flap cell carries every announcement. Simulation noise stays as quiet tabular text."
    />
    <div
      style={{
        ...plateStyle,
        height: 475,
        marginTop: 56,
        padding: 40,
        display: 'flex',
        alignItems: 'center',
        gap: 80,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Cell value="S" size={190} width={150} />
        <Cell value="W" size={190} width={150} />
        <Cell value="A" size={190} width={150} amber />
        <Cell value="R" size={190} width={150} />
        <Cell value="M" size={190} width={150} />
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ ...kickerStyle, fontSize: 20 }}>the fold</div>
        <ul style={{ fontSize: 30, lineHeight: 1.6, marginTop: 22, paddingLeft: 36 }}>
          <li>amber appears once, on the signal</li>
          <li>ivory glyphs sit on charcoal plate</li>
          <li>an empty row reads —, never a guess</li>
          <li>only semantic state earns motion</li>
        </ul>
      </div>
    </div>
    <p style={{ ...ledeStyle, marginTop: 40, color: C.amber }}>
      The anti-reference is a gray developer console. The world is the show.
    </p>
    <Footer />
  </div>
);

export default Grammar;
