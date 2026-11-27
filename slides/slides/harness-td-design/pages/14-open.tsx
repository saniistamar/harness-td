import type { Page } from '@open-slide/core';
import Footer from '../components/Footer';
import Head from '../components/Head';
import { base, plateStyle } from '../theme';

const Open: Page = () => (
  <div style={base}>
    <Head
      kicker="open sketches"
      title="what is not drawn yet"
      lede="These are named debts, not hidden ones. Each waits for its own ruling."
    />
    <div style={{ ...plateStyle, marginTop: 62, padding: 36 }}>
      <ul style={{ fontSize: 34, lineHeight: 1.75, paddingLeft: 44, margin: 0 }}>
        <li>play-mode auth: the gate exists, the mechanism does not</li>
        <li>content numbers: jitter bands, events, elites belong to the panel</li>
        <li>mobile: stage and board stack below 900px</li>
        <li>master tenancy: out of scope for this siege</li>
      </ul>
    </div>
    <div
      style={{
        fontFamily: 'var(--osd-font-display)',
        fontSize: 58,
        color: 'var(--osd-accent)',
        marginTop: 70,
        lineHeight: 1.15,
      }}
    >
      the tower holds the line while the world runs —
      <br />
      rewrite its modules to survive.
    </div>
    <Footer />
  </div>
);

export default Open;
