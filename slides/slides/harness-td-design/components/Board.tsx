import Cell from './Cell';
import Row from './Row';
import { C, DISPLAY, MONO, labelStyle, monoStyle, plateStyle } from '../theme';

export type ModuleState = 'LIVE' | 'STAGED' | 'IDLE' | '—';

type BoardProps = {
  wave: string;
  clock: string;
  elapsed: number;
  roll: string;
  modules: { id: string; state: ModuleState }[];
  integrity: number;
  resource: number;
  kills: number;
  status?: string;
  degraded?: boolean;
  toast?: string;
  gate?: string;
};

const stateColor = (state: ModuleState) =>
  state === 'LIVE' ? C.sage : state === 'STAGED' ? 'var(--osd-accent)' : C.muted;

const band = (integrity: number) =>
  integrity < 25 ? C.danger : integrity < 50 ? C.amberDeep : C.ivory;

const Counter = ({ label, value, color = C.ivory }: { label: string; value: string; color?: string }) => (
  <div style={{ borderTop: `1px solid ${C.ringFaint}`, paddingTop: 5 }}>
    <div
      style={{
        fontFamily: MONO,
        fontSize: 11,
        letterSpacing: '0.14em',
        textTransform: 'uppercase',
        color: C.muted,
        lineHeight: 1.4,
      }}
    >
      {label}
    </div>
    <div style={{ fontFamily: MONO, fontSize: 19, fontVariantNumeric: 'tabular-nums', color, lineHeight: 1.3 }}>
      {value}
    </div>
  </div>
);

// The Board at the deck's scale: 470px, the same row order as DESIGN.md § Layout.
export default function Board({
  wave,
  clock,
  elapsed,
  roll,
  modules,
  integrity,
  resource,
  kills,
  status,
  degraded = false,
  toast,
  gate,
}: BoardProps) {
  return (
    <div
      style={{
        width: 470,
        ...plateStyle,
        padding: 18,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          fontFamily: DISPLAY,
          fontSize: 30,
          color: C.ivory,
          borderBottom: `1px solid ${C.ring}`,
          paddingBottom: 8,
        }}
      >
        harness-td
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ ...labelStyle, width: 84 }}>wave</div>
        <Cell value={wave} size={64} width={100} amber />
        <div style={{ fontFamily: DISPLAY, fontSize: 26, marginLeft: 'auto', color: C.ivory }}>{clock}</div>
      </div>

      <div style={{ display: 'flex', gap: 3, justifyContent: 'flex-end' }}>
        {Array.from({ length: 12 }).map((_, i) => (
          <div
            key={i}
            style={{
              width: 6,
              height: 16,
              background: i < elapsed ? (i >= 9 ? C.amber : C.amberDim) : C.ringFaint,
            }}
          />
        ))}
      </div>

      <Row label="roll" labelWidth={84}>
        <Cell value={roll} size={38} width={140} amber={roll !== '—'} />
      </Row>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        {modules.map((m) => (
          <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ ...monoStyle, fontSize: 13, color: C.muted, width: 150 }}>{m.id}</span>
            <span
              style={{
                ...labelStyle,
                fontSize: 11,
                color: stateColor(m.state),
                border: `1px solid ${C.ring}`,
                background: C.surface,
                padding: '2px 8px',
              }}
            >
              {m.state}
            </span>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
        <Counter label="integrity" value={String(integrity)} color={band(integrity)} />
        <Counter label="resource" value={String(resource)} />
        <Counter label="kills" value={String(kills)} />
      </div>

      {status ? (
        <div
          style={{
            ...monoStyle,
            fontSize: 13,
            border: `1px solid ${degraded ? C.danger : C.ring}`,
            color: degraded ? C.danger : C.muted,
            padding: '5px 9px',
          }}
        >
          {status}
        </div>
      ) : null}

      {toast ? (
        <div
          style={{
            ...monoStyle,
            fontSize: 13,
            border: `1px solid ${C.danger}`,
            color: C.danger,
            padding: '5px 9px',
          }}
        >
          {toast}
        </div>
      ) : null}

      <div
        style={{
          marginTop: 'auto',
          border: `1px solid ${C.amberDim}`,
          color: 'var(--osd-accent)',
          padding: '9px 10px',
          textAlign: 'center',
          fontFamily: MONO,
          fontSize: 15,
          letterSpacing: '0.14em',
        }}
      >
        {gate ?? 'play — manual override'}
      </div>
    </div>
  );
}
