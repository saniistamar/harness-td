import { C, MONO } from '../theme';

export type EnemyKind = 'fork' | 'triangle' | 'hexagon' | 'ring';

export type Enemy = {
  kind: EnemyKind;
  angle: number;
  radius?: number;
  hp?: number;
};

type PieProps = {
  enemies?: Enemy[];
  integrity?: number;
  approach?: number;
  compact?: boolean;
};

const point = (angle: number, r: number): readonly [number, number] => {
  const a = (angle * Math.PI) / 180;
  return [300 + r * Math.cos(a), 300 + r * Math.sin(a)];
};

const arc = (r: number, from: number, span: number) => {
  const [x1, y1] = point(from, r);
  const [x2, y2] = point(from + span, r);
  return `M ${x1} ${y1} A ${r} ${r} 0 ${span > 180 ? 1 : 0} 1 ${x2} ${y2}`;
};

const localArc = (r: number, span: number) => {
  const a = (-90 * Math.PI) / 180;
  const b = ((-90 + span) * Math.PI) / 180;
  return `M ${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)} A ${r} ${r} 0 ${span > 180 ? 1 : 0} 1 ${(r * Math.cos(b)).toFixed(1)} ${(r * Math.sin(b)).toFixed(1)}`;
};

export function Glyph({ kind, hp = 1 }: { kind: EnemyKind; hp?: number }) {
  const stroke = kind === 'ring' ? C.muted : C.ivory;
  const common = { fill: 'none', stroke, strokeWidth: 2, strokeLinecap: 'round' as const };
  return (
    <g>
      {kind === 'fork' ? (
        <path {...common} d="M0 16 L0 -3 M-7 -10 L-7 2 M0 -12 L0 2 M7 -10 L7 2 M-8 -3 L8 -3" />
      ) : null}
      {kind === 'triangle' ? (
        <>
          <path {...common} d="M0 -11 L9 8 L-9 8 Z" />
          <path {...common} d="M0 -11 L0 -16" />
        </>
      ) : null}
      {kind === 'hexagon' ? (
        <>
          <path {...common} strokeWidth={3} d="M0 -13 L11 -7 L11 7 L0 13 L-11 7 L-11 -7 Z" />
          <path {...common} d="M0 -13 L0 -18" />
        </>
      ) : null}
      {kind === 'ring' ? (
        <>
          <circle {...common} r={11} />
          <path {...common} d="M-14 5 A 14 14 0 0 1 14 5 M-18 9 L18 9" />
        </>
      ) : null}
      {hp < 1 ? (
        <path d={localArc(21, 360 * hp)} fill="none" stroke="var(--osd-accent)" strokeWidth={2} />
      ) : null}
    </g>
  );
}

// The arena as a round field: a spawn rim, the inner keepout, a tower drawn
// as a pie, and the integrity ring. Symbols, never food illustration.
export default function Pie({ enemies = [], integrity = 100, approach, compact }: PieProps) {
  const scallops = Array.from({ length: 32 }, (_, i) => point(i * 11.25, i % 2 === 0 ? 47 : 42))
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');
  const fill = Math.max(0, Math.min(100, integrity));
  const [ax, ay] = approach === undefined ? [0, 0] : point(approach, compact ? 125 : 250);
  const [bx, by] = approach === undefined ? [0, 0] : point(approach, 72);

  return (
    <svg viewBox={compact ? '170 170 260 260' : '0 0 600 600'} style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden>
      <circle cx={300} cy={300} r={compact ? 125 : 250} fill="none" stroke={C.ring} strokeWidth={1} strokeDasharray="5 8" />
      <circle cx={300} cy={300} r={66} fill="none" stroke={C.ringFaint} strokeWidth={1} strokeDasharray="3 6" />
      <circle cx={300} cy={300} r={62} fill="none" stroke={C.ring} strokeWidth={1} />
      {fill >= 100 ? (
        <circle cx={300} cy={300} r={62} fill="none" stroke="var(--osd-accent)" strokeWidth={5} />
      ) : (
        <path d={arc(62, -90, 3.6 * fill)} fill="none" stroke="var(--osd-accent)" strokeWidth={5} />
      )}
      <polygon points={scallops} fill={C.surface} stroke={C.ivory} strokeWidth={2} />
      <circle cx={300} cy={300} r={52} fill="none" stroke={C.ringFaint} strokeWidth={1} strokeDasharray="2 5" />
      {Array.from({ length: 6 }, (_, i) => {
        const [x, y] = point(i * 60, 44);
        return <path key={`s${i}`} d={`M300 300 L${x.toFixed(1)} ${y.toFixed(1)}`} stroke={C.ring} strokeWidth={1} />;
      })}
      <circle cx={300} cy={300} r={4} fill={C.ring} />
      {approach === undefined ? null : (
        <>
          <path d={`M${ax.toFixed(1)} ${ay.toFixed(1)} L${bx.toFixed(1)} ${by.toFixed(1)}`} stroke={C.danger} strokeWidth={2} strokeDasharray="7 7" fill="none" />
          <text x={point(approach, compact ? 105 : 155)[0]} y={point(approach, compact ? 105 : 155)[1]} fill={C.danger} fontFamily={MONO} fontSize={14} textAnchor="middle">
            −5
          </text>
        </>
      )}
      {enemies.map((enemy, i) => {
        const [x, y] = point(enemy.angle, enemy.radius ?? 210);
        return (
          <g key={`${enemy.kind}-${i}`} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(enemy.angle + 180).toFixed(1)})`}>
            <Glyph kind={enemy.kind} hp={enemy.hp} />
          </g>
        );
      })}
      {compact ? null : (
        <>
          <text x={300} y={30} fill={C.muted} fontFamily={MONO} fontSize={12} textAnchor="middle" letterSpacing={2}>
            SPAWN RIM
          </text>
          <text x={300} y={584} fill={C.muted} fontFamily={MONO} fontSize={12} textAnchor="middle" letterSpacing={2}>
            keepout · modules stand here
          </text>
        </>
      )}
    </svg>
  );
}
