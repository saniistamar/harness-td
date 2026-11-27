import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, MONO, base, monoStyle, proseStyle } from '../theme';

const pt = (a: number, r: number) => [200 + r * Math.cos((a * Math.PI) / 180), 200 + r * Math.sin((a * Math.PI) / 180)] as const;

function BigPie({ integrity }: { integrity: number }) {
  const scallops = Array.from({ length: 32 }, (_, i) => pt(i * 11.25, i % 2 === 0 ? 140 : 132))
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');
  const [x1, y1] = pt(-90, 154);
  const [x2, y2] = pt(-90 + 3.6 * integrity, 154);
  return (
    <svg viewBox="0 0 400 400" style={{ width: '100%', height: '100%' }} aria-hidden>
      <circle cx={200} cy={200} r={154} fill="none" stroke={C.ring} strokeWidth={1} />
      {integrity >= 100 ? (
        <circle cx={200} cy={200} r={154} fill="none" stroke="var(--osd-accent)" strokeWidth={8} />
      ) : (
        <path d={`M${x1} ${y1} A 154 154 0 ${integrity > 28 ? 1 : 0} 1 ${x2} ${y2}`} fill="none" stroke="var(--osd-accent)" strokeWidth={8} />
      )}
      <polygon points={scallops} fill={C.surface} stroke={C.ivory} strokeWidth={2} />
      <circle cx={200} cy={200} r={146} fill="none" stroke={C.ringFaint} strokeDasharray="2 6" />
      {Array.from({ length: 6 }, (_, i) => {
        const [x, y] = pt(i * 60, 136);
        return <path key={i} d={`M200 200 L${x.toFixed(1)} ${y.toFixed(1)}`} stroke={C.ring} strokeWidth={1} />;
      })}
      <circle cx={200} cy={200} r={5} fill={C.ring} />
      {integrity < 100 ? (
        <path d={`M200 200 L${pt(200, 138)[0]} ${pt(200, 138)[1]} A 138 138 0 0 1 ${pt(248, 138)[0]} ${pt(248, 138)[1]} Z`} fill="none" stroke={C.danger} strokeWidth={1} strokeDasharray="4 4" />
      ) : null}
    </svg>
  );
}

const STATES = [
  ['FULL', '100', 'the crust ring is whole · six slice lines'],
  ['AFTER A LEAK', '−5', 'the ring shortens · one wedge marked for the loss'],
  ['RETRY', '100', 'health refills · the wave re-plans · nothing rolls back · number stays'],
] as const;

const PieDetail: Page = () => (
  <div style={base}>
    <Head
      kicker="02 · the subject"
      title="the pie, large"
      lede="The tower is the star of the skin. Six slice lines, a crimped edge and a crust ring carry the whole state."
    />
    <Spread
      frame={
        <Frame tag="LANGUAGE 02 — THE TOWER DRAWING">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, height: '100%', padding: 18, boxSizing: 'border-box' }}>
            {STATES.map(([name, value, note]) => (
              <div key={name} style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: 14, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <div style={{ ...monoStyle, fontSize: 11, color: C.muted, letterSpacing: '0.12em' }}>{name}</div>
                <div style={{ flex: 1, minHeight: 0 }}>
                  <BigPie integrity={name === 'FULL' || name === 'RETRY' ? 100 : 95} />
                </div>
                <div style={{ fontFamily: MONO, fontSize: 22, color: 'var(--osd-accent)' }}>{value}</div>
                <div style={{ ...proseStyle, fontSize: 14, color: C.muted, marginTop: 4 }}>{note}</div>
              </div>
            ))}
          </div>
        </Frame>
      }
    >
      <Margin kind="rule" cite="harness-td/019 D2">
        <Claim kind="settled" />
        At zero the field clears, integrity refills to 100 and the wave re-plans with nothing rolled back — its number stays, the
        clock keeps running. The drawing shows a retry; it does not show a repair rule.
      </Margin>
      <Margin kind="skin" cite="harness-td-pie · this spread">
        <Claim kind="proposed" />
        The wedge mark is a visual note, not a bite timer. Damage remains one fixed subtraction on
        contact.
      </Margin>
    </Spread>
    <Footer />
  </div>
);

export default PieDetail;
