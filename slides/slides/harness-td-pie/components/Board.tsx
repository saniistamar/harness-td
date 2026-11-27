import { C, DISPLAY, MONO } from '../theme';

type BoardProps = {
  wave: string;
  clock: string;
  elapsed?: number;
  integrity: string;
  resource: string;
  kills: string;
  status?: string;
  gate?: string;
};

const Counter = ({ label, value }: { label: string; value: string }) => (
  <div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
    <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.12em', color: C.muted }}>{label}</div>
    <div style={{ fontFamily: DISPLAY, fontSize: 27, fontWeight: 700, lineHeight: 1.1, marginTop: 3 }}>{value}</div>
  </div>
);

// The Board's row order and labels, unchanged. The warm palette is the skin.
export default function Board({
  wave,
  clock,
  elapsed = 0,
  integrity,
  resource,
  kills,
  status = 'connected · 20 Hz',
  gate = 'open editor',
}: BoardProps) {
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
      <div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 12, paddingTop: 12 }}>
        <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.16em', color: C.muted }}>WAVE</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 5 }}>
          <span
            style={{
              fontFamily: DISPLAY,
              fontSize: 44,
              fontWeight: 700,
              lineHeight: 1,
              color: 'var(--osd-accent)',
              border: `1px solid ${C.ring}`,
              borderRadius: 'var(--osd-radius)',
              background: C.surface,
              padding: '2px 12px',
            }}
          >
            {wave}
          </span>
          <span style={{ fontFamily: DISPLAY, fontSize: 27, fontWeight: 600 }}>{clock}</span>
        </div>
        <div style={{ display: 'flex', gap: 5, marginTop: 10 }}>
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} style={{ width: 8, height: 12, background: i < elapsed ? 'var(--osd-accent)' : C.ringFaint }} />
          ))}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginTop: 16 }}>
        <Counter label="integrity" value={integrity} />
        <Counter label="resource" value={resource} />
        <Counter label="kills" value={kills} />
      </div>
      <div
        style={{
          border: `1px solid ${C.ring}`,
          borderRadius: 'var(--osd-radius)',
          background: C.surface,
          color: C.muted,
          padding: '7px 10px',
          fontFamily: MONO,
          fontSize: 11,
          marginTop: 16,
        }}
      >
        {status}
      </div>
      <div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 14, paddingTop: 10 }}>
        <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.14em', color: C.muted }}>MODULES</div>
        {[
          ['guard', 'LIVE', C.sage],
          ['sentry', 'STAGED', 'var(--osd-accent)'],
          ['—', 'IDLE', C.muted],
        ].map(([name, state, color]) => (
          <div key={name} style={{ display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 12, color: color as string, marginTop: 7 }}>
            <span>{name}</span>
            <span>{state}</span>
          </div>
        ))}
      </div>
      <div style={{ flex: 1 }} />
      <div
        style={{
          border: `1px solid var(--osd-accent)`,
          borderRadius: 'var(--osd-radius)',
          padding: '9px 12px',
          color: 'var(--osd-accent)',
          fontFamily: MONO,
          fontSize: 13,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          textAlign: 'center',
        }}
      >
        {gate}
      </div>
    </div>
  );
}
