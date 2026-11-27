import type { ReactNode } from 'react';
import { C, DISPLAY, MONO, monoStyle, proseStyle } from '../theme';

// Plain mechanics drawing: circles, squares, triangles, bars and hairlines.
// No screen chrome, no skin, no realistic objects.

export function Field({ enemies = 3, modules = 2 }: { enemies?: number; modules?: number }) {
  const enemyAngles = [205, 310, 75, 145, 255];
  const moduleAngles = [25, 200, 125, 320];
  const polar = (a: number, r: number) => [310 + r * Math.cos((a * Math.PI) / 180), 310 + r * Math.sin((a * Math.PI) / 180)];
  return (
    <svg viewBox="0 0 620 620" style={{ width: '100%', height: '100%' }} aria-hidden>
      <circle cx={310} cy={310} r={248} fill="none" stroke={C.ring} strokeDasharray="5 8" />
      <circle cx={310} cy={310} r={44} fill={C.surface} stroke={C.ivory} strokeWidth={2} />
      {Array.from({ length: modules }, (_, i) => {
        const [x, y] = polar(moduleAngles[i], 145);
        return <rect key={`m${i}`} x={x - 13} y={y - 13} width={26} height={26} fill="none" stroke={C.ivory} strokeWidth={2} />;
      })}
      {Array.from({ length: enemies }, (_, i) => {
        const [x, y] = polar(enemyAngles[i], 215);
        return <path key={`e${i}`} d={`M${x} ${y - 11} L${x + 10} ${y + 8} L${x - 10} ${y + 8} Z`} fill="none" stroke={C.ivory} strokeWidth={2} />;
      })}
      <text x={310} y={34} textAnchor="middle" fill={C.muted} fontFamily={MONO} fontSize={12} letterSpacing={2}>
        SPAWN RING
      </text>
      <text x={310} y={598} textAnchor="middle" fill={C.muted} fontFamily={MONO} fontSize={12} letterSpacing={2}>
        TOWER
      </text>
    </svg>
  );
}

export function Meter({ value, label, warn = 50, danger = 25 }: { value: number; label: string; warn?: number; danger?: number }) {
  const tone = value <= danger ? C.danger : value <= warn ? C.amberDeep : 'var(--osd-accent)';
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', ...monoStyle, fontSize: 13, color: C.muted }}>
        <span>{label}</span>
        <span style={{ color: tone }}>{value}</span>
      </div>
      <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
        {Array.from({ length: 20 }, (_, i) => (
          <span key={i} style={{ flex: 1, height: 18, background: i * 5 < value ? tone : C.ringFaint }} />
        ))}
      </div>
    </div>
  );
}

export function NodeBox({ x, y, kind, title, cost }: { x: number; y: number; kind: 'flow' | 'value'; title: string; cost: string }) {
  return (
    <g>
      <rect x={x} y={y} width={240} height={86} rx={4} fill={C.surface} stroke={C.ring} />
      <rect x={x} y={y} width={240} height={24} fill={kind === 'flow' ? C.flowHeader : C.valueHeader} />
      <text x={x + 10} y={y + 17} fill={C.ivory} fontFamily={MONO} fontSize={11} letterSpacing={2}>
        {kind.toUpperCase()}
      </text>
      <text x={x + 228} y={y + 17} textAnchor="end" fill="var(--osd-accent)" fontFamily={MONO} fontSize={11}>
        t {cost}
      </text>
      <text x={x + 10} y={y + 57} fill={C.ivory} fontFamily={DISPLAY} fontSize={22} fontWeight={600}>
        {title}
      </text>
      <circle cx={x - 5} cy={y + 43} r={5} fill={C.ground} stroke={C.ivory} strokeWidth={2} />
      <circle cx={x + 245} cy={y + 43} r={5} fill={C.ground} stroke={C.ivory} strokeWidth={2} />
      <text x={x - 14} y={y + 47} textAnchor="end" fill={C.muted} fontFamily={MONO} fontSize={9}>in</text>
      <text x={x + 254} y={y + 47} fill={C.muted} fontFamily={MONO} fontSize={9}>out</text>
    </g>
  );
}

export function Fact({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <div style={{ border: `1px solid ${C.ring}`, borderRadius: 'var(--osd-radius)', background: C.surface, padding: 16, minWidth: 0 }}>
      <div style={{ ...monoStyle, fontSize: 11, color: C.muted, letterSpacing: '0.12em' }}>{n}</div>
      <div style={{ fontFamily: DISPLAY, fontSize: 27, fontWeight: 600, marginTop: 4 }}>{title}</div>
      <div style={{ ...proseStyle, fontSize: 15, color: C.muted, marginTop: 8 }}>{children}</div>
    </div>
  );
}
