import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Head from '../components/Head';
import { C, DISPLAY, MONO, base, citeStyle, labelStyle, monoStyle, proseStyle } from '../theme';

type Debt = { title: string; detail: string; cite: string };

const debts: Debt[] = [
  {
    title: 'money',
    detail: 'No upgrade mechanic exists. Placement and the move charge are the only sinks; the ladder is four rungs and programs.',
    cite: 'world.rs; 008 Current state',
  },
  {
    title: 'attended time',
    detail: 'The world freezes when unwatched. The return is not rewarded with change. Drop the label, reward the return, or own it.',
    cite: 'PRODUCT.md § Operating Context; 13',
  },
  {
    title: 'play-mode auth',
    detail: 'The gate exists; the mechanism does not. Viewing stays open either way.',
    cite: 'PRODUCT.md § Open product decision',
  },
  {
    title: 'content numbers',
    detail: 'Jitter bands, named events, elite stats: the panel owns them. This deck owns only the shape.',
    cite: '006 D2; 12',
  },
  {
    title: 'mobile',
    detail: 'The rig stacks below 900px on paper; no page sketches the stacked first minute.',
    cite: 'DESIGN.md § Layout',
  },
  {
    title: 'master tenancy',
    detail: 'Out of scope for the siege and for this deck. The schema keeps the seam; the product does not.',
    cite: '002 § Non-goals',
  },
  {
    title: 'the fold',
    detail: 'The deck shows states, not the fold itself. A still can carry a before/after, never the 36 ms cascade.',
    cite: 'DESIGN.md § Components',
  },
  {
    title: 'this deck',
    detail: 'A reading, dated 2026-11-27, at low precision and high accuracy. The source wins on every disagreement.',
    cite: 'cover; 02',
  },
];

const Debt = ({ d }: { d: Debt }) => (
  <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
      <Claim kind="question" />
      <span style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: 700 }}>{d.title}</span>
      <span style={{ ...monoStyle, fontSize: 10, color: C.muted, marginLeft: 'auto' }}>{d.cite}</span>
    </div>
    <div style={{ ...proseStyle, fontSize: 15, color: C.muted, marginTop: 4 }}>{d.detail}</div>
  </div>
);

const Open: Page = () => (
  <div style={base}>
    <Head
      kicker="16 · what is not drawn"
      title="named debts"
      lede="The deck claims no more than it shows. Each of these waits for its own ruling."
    />
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '18px 40px', marginTop: 24 }}>
      {debts.map((d) => (
        <Debt key={d.title} d={d} />
      ))}
    </div>

    <div style={{ marginTop: 'auto' }}>
      <div
        style={{
          fontFamily: DISPLAY,
          fontSize: 46,
          color: 'var(--osd-accent)',
          lineHeight: 1.1,
        }}
      >
        the tower holds the line while the world runs —
        <br />
        rewrite its modules to survive.
      </div>
      <div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 12 }}>
        <span style={labelStyle}>status </span>a dated reading · 2026-11-27 · the source wins
        <span style={{ marginLeft: 18 }}>
          <span style={citeStyle}>sources: DESIGN.md · PRODUCT.md · journals 002 / 006 / 008</span>
        </span>
      </div>
    </div>
    <Footer />
  </div>
);

export default Open;
