import type { Page } from '@open-slide/core';
import Cell from '../components/Cell';
import Dot from '../components/Dot';
import Footer from '../components/Footer';
import Head from '../components/Head';
import Row from '../components/Row';
import { C, base, labelStyle, plateStyle } from '../theme';

type CounterProps = {
  label: string;
  value: string;
};

const Counter = ({ label, value }: CounterProps) => (
  <div style={{ borderTop: `1px solid ${C.ringFaint}`, paddingTop: 6 }}>
    <div
      style={{
        fontSize: 13,
        letterSpacing: '0.14em',
        textTransform: 'uppercase',
        color: C.muted,
        lineHeight: 1.5,
      }}
    >
      {label}
    </div>
    <div style={{ fontSize: 20, fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>
      {value}
    </div>
  </div>
);

const Spectate: Page = () => (
  <div style={base}>
    <Head
      kicker="screen 01 — spectate"
      title="the live board"
      lede="Spectating is the default. No login, no click first. The arena leads; the board announces it."
    />
    <div style={{ display: 'flex', gap: 26, height: 545, marginTop: 54 }}>
      <div
        style={{
          flex: 1,
          background: C.ground,
          border: `1px solid ${C.ring}`,
          borderRadius: 'var(--osd-radius)',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: 180,
            top: 20,
            width: 700,
            height: 700,
            borderRadius: '50%',
            border: `1px solid ${C.ringFaint}`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 270,
            top: 110,
            width: 520,
            height: 520,
            borderRadius: '50%',
            border: `1px solid ${C.ring}`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 360,
            top: 200,
            width: 340,
            height: 340,
            borderRadius: '50%',
            border: `1px dashed ${C.ring}`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 516,
            top: 356,
            width: 30,
            height: 30,
            borderRadius: '50%',
            border: `3px solid ${C.sage}`,
          }}
        />
        <Dot x={300} y={150} />
        <Dot x={430} y={90} shield />
        <Dot x={620} y={140} />
        <Dot x={780} y={250} />
        <Dot x={250} y={320} />
        <Dot x={370} y={410} shield />
        <Dot x={740} y={440} />
        <Dot x={520} y={470} />
        <div style={{ position: 'absolute', left: 26, top: 22, ...labelStyle }}>
          the arena — spawn rim, module orbits, vectors
        </div>
      </div>
      <div
        style={{
          width: 470,
          ...plateStyle,
          padding: 22,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div
          style={{
            fontFamily: 'var(--osd-font-display)',
            fontSize: 32,
            color: C.ivory,
            borderBottom: `1px solid ${C.ring}`,
            paddingBottom: 12,
          }}
        >
          harness-td
        </div>
        <Row label="wave">
          <Cell value="07" size={78} width={118} amber />
        </Row>
        <Row label="next wave" labelWidth={150}>
          <div style={{ display: 'flex', gap: 8 }}>
            <Cell value="0" size={56} width={52} />
            <Cell value="0" size={56} width={52} />
            <Cell value="1" size={56} width={52} />
            <Cell value="9" size={56} width={52} />
          </div>
        </Row>
        <div
          style={{
            height: 8,
            background: `repeating-linear-gradient(to right, ${C.amberDim} 0 26px, ${C.ringFaint} 26px 44px)`,
          }}
        />
        <Row label="roll">
          <Cell value="SWARM" size={52} width={180} amber />
        </Row>
        <div style={{ ...plateStyle, padding: 12, ...labelStyle }}>
          module 1 · live
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 12,
          }}
        >
          <Counter label="integrity" value="85" />
          <Counter label="resource" value="12339" />
          <Counter label="kills" value="2699" />
        </div>
        <div
          style={{
            marginTop: 'auto',
            border: `1px solid ${C.amberDim}`,
            color: 'var(--osd-accent)',
            padding: '12px 14px',
            textAlign: 'center',
            fontSize: 22,
            letterSpacing: '0.16em',
          }}
        >
          play — manual override
        </div>
      </div>
    </div>
    <Footer />
  </div>
);

export default Spectate;
