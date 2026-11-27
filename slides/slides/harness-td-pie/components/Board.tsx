import Claim from './Claim';
import type { ModuleState } from './Pie';
import { C, DISPLAY, MONO } from '../theme';

type BoardProps = {
  wave: string;
  clock: string;
  elapsed?: number;
  integrity: string;
  resource: string;
  income: string;
  kills: string;
  highest: string;
  restarts: string;
  status?: string;
  mode?: string;
  author?: { lastLoad: string; tick: string };
};

// Roster state is carried by shape: filled = live, hollow = staged,
// dashed = refused, dash = empty. A mark never changes hue.
export function ModuleMark({ state, size = 10 }: { state: ModuleState; size?: number }) {
  if (state === 'empty') {
    return <span style={{ display: 'inline-block', width: size, height: 2, background: C.muted, flexShrink: 0 }} />;
  }
  return (
    <span
      style={{
        display: 'inline-block',
        width: size,
        height: size,
        boxSizing: 'border-box',
        flexShrink: 0,
        background: state === 'live' ? C.ivory : 'transparent',
        border: `1px ${state === 'refused' ? 'dashed' : 'solid'} ${state === 'refused' ? C.danger : C.ivory}`,
      }}
    />
  );
}

const band = (value: string) => {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n) || n > 50) return 'var(--osd-accent)';
  return n > 25 ? C.amberDeep : C.danger;
};

const Counter = ({ label, value, colour, bar }: { label: string; value: string; colour?: string; bar?: number }) => (
  <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 6, minWidth: 0 }}>
    <div style={{ fontFamily: MONO, fontSize: 8, lineHeight: '10px', height: 20, letterSpacing: 0, color: C.muted, whiteSpace: 'nowrap' }}>{label}</div>
    <div style={{ fontFamily: DISPLAY, fontSize: 19, fontWeight: 700, lineHeight: 1.1, marginTop: 2, color: colour }}>{value}</div>
    {bar === undefined ? null : (
      <div style={{ height: 3, marginTop: 3, background: C.ringFaint }}>
        <div style={{ width: `${Math.max(0, Math.min(100, bar))}%`, height: '100%', background: colour }} />
      </div>
    )}
  </div>
);

const ROSTER: Array<[string, string, ModuleState]> = [
  ['guard', 'LIVE', 'live'],
  ['sentry', 'STAGED', 'staged'],
  ['—', 'IDLE', 'empty'],
];

// The Board's row order and labels, unchanged. Health is the only counter
// with a band colour and a bar; the other five are one ivory channel.
export default function Board({
  wave,
  clock,
  elapsed = 0,
  integrity,
  resource,
  income,
  kills,
  highest,
  restarts,
  status = 'connected · 20 Hz',
  mode = 'read only',
  author = { lastLoad: 'guard', tick: 't0000' },
}: BoardProps) {
  const health = band(integrity);
  return (
    <div
      style={{
        height: '100%',
        boxSizing: 'border-box',
        border: `1px solid ${C.ring}`,
        borderRadius: 'var(--osd-radius)',
        background: C.panel,
        padding: 14,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span style={{ fontFamily: DISPLAY, fontSize: 19, fontWeight: 600, letterSpacing: '0.03em' }}>harness-td</span>
        <span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.16em', color: C.muted }}>BOARD</span>
      </div>
      <div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 10, paddingTop: 10 }}>
        <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.16em', color: C.muted }}>WAVE</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 4 }}>
          <span
            style={{
              fontFamily: DISPLAY,
              fontSize: 40,
              fontWeight: 700,
              lineHeight: 1,
              color: 'var(--osd-accent)',
              border: `1px solid ${C.ring}`,
              borderRadius: 'var(--osd-radius)',
              background: C.surface,
              padding: '1px 11px',
            }}
          >
            {wave}
          </span>
          <span style={{ fontFamily: DISPLAY, fontSize: 24, fontWeight: 600 }}>{clock}</span>
        </div>
        <div style={{ display: 'flex', gap: 5, marginTop: 9 }}>
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} style={{ width: 8, height: 12, background: i < elapsed ? 'var(--osd-accent)' : C.ringFaint }} />
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontFamily: MONO, fontSize: 8, color: C.muted }}>
          <span>t 0000</span>
          <span>t 1200</span>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 7, marginTop: 13 }}>
        <Counter label="integrity" value={integrity} colour={health} bar={Number.parseInt(integrity, 10)} />
        <Counter label="resource" value={resource} />
        <Counter label="income/min" value={income} />
        <Counter label="kills" value={kills} />
        <Counter label="highest" value={highest} />
        <Counter label="restarts" value={restarts} />
      </div>
      <div
        style={{
          border: `1px solid ${C.ring}`,
          borderRadius: 'var(--osd-radius)',
          background: C.surface,
          color: C.muted,
          padding: '6px 10px',
          fontFamily: MONO,
          fontSize: 10,
          marginTop: 13,
        }}
      >
        {status}
      </div>
      <div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 11, paddingTop: 8 }}>
        <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.14em', color: C.muted }}>MODULES</div>
        {ROSTER.map(([name, state, mark]) => (
          <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: MONO, fontSize: 11, color: C.muted, marginTop: 6 }}>
            <ModuleMark state={mark} />
            <span style={{ flex: 1 }}>{name}</span>
            <span>{state}</span>
          </div>
        ))}
      </div>
      <div style={{ border: `1px solid ${C.ring}`, borderRadius: 'var(--osd-radius)', background: C.node, padding: '6px 9px', marginTop: 11 }}>
        <div style={{ fontFamily: MONO, fontSize: 8, letterSpacing: '0.12em', color: C.muted }}>
          <Claim kind="proposed" />author outside this page
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 10, marginTop: 4 }}>
          <span>last load · {author.lastLoad}</span>
          <span style={{ color: 'var(--osd-accent)' }}>{author.tick}</span>
        </div>
      </div>
      <div style={{ flex: 1 }} />
      <div
        style={{
          border: `1px solid ${C.ring}`,
          borderRadius: 'var(--osd-radius)',
          padding: '8px 12px',
          color: C.muted,
          fontFamily: MONO,
          fontSize: 12,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          textAlign: 'center',
        }}
      >
        {mode}
      </div>
    </div>
  );
}
