import { C, MONO, plateStyle } from '../theme';

const polar = (cx: number, cy: number, r: number, deg: number): [number, number] => [
  cx + r * Math.cos((deg * Math.PI) / 180),
  cy + r * Math.sin((deg * Math.PI) / 180),
];

const poly = (cx: number, cy: number, r: number, n: number, rot = 0) =>
  Array.from({ length: n }, (_, i) => polar(cx, cy, r, rot + (i * 360) / n))
    .map((p) => p.join(','))
    .join(' ');

const arc = (cx: number, cy: number, r: number, frac: number) => {
  if (frac <= 0) return '';
  const start: [number, number] = [cx, cy - r];
  if (frac >= 1) {
    return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r}`;
  }
  const [x, y] = polar(cx, cy, r, -90 + 360 * frac);
  return `M ${start[0]} ${start[1]} A ${r} ${r} 0 ${frac > 0.5 ? 1 : 0} 1 ${x} ${y}`;
};

type GlyphProps = {
  x: number;
  y: number;
  r: number;
  n: number;
  health: number;
  shield?: boolean;
  ghost?: boolean;
  rot?: number;
};

// The arena's glyph contract (008 Current state, D8): archetype as vertex
// count, a nose tick for heading, health as arc length with a damage hue,
// the shield as a double outline.
export function Glyph({ x, y, r, n, health, shield = false, ghost = false, rot = 0 }: GlyphProps) {
  const [nx, ny] = polar(x, y, r + 7, rot);
  const healthColor = health < 0.25 ? C.danger : health < 0.5 ? C.amberDeep : C.ivory;
  return (
    <g opacity={ghost ? 0.45 : 1}>
      {shield ? (
        <polygon points={poly(x, y, r + 5, n, rot)} fill="none" stroke={C.ivory} strokeWidth={1} />
      ) : null}
      <polygon
        points={poly(x, y, r, n, rot)}
        fill={ghost ? 'none' : C.panel}
        stroke={C.ivory}
        strokeWidth={1.5}
        strokeDasharray={ghost ? '5 4' : undefined}
      />
      <line x1={x} y1={y} x2={nx} y2={ny} stroke={C.ivory} strokeWidth={1.5} />
      <path d={arc(x, y, r + 10, health)} fill="none" stroke={healthColor} strokeWidth={2} />
    </g>
  );
}

type ArenaProps = {
  width?: number;
  height?: number;
  leak?: boolean;
  flash?: boolean;
  swap?: boolean;
  modules?: 'boot' | 'live';
};

export default function Arena({
  width = 700,
  height = 650,
  leak = false,
  flash = false,
  swap = false,
  modules = 'boot',
}: ArenaProps) {
  const cx = width / 2;
  const cy = height / 2;
  const scale = Math.min(width / 700, height / 650);
  const mods = [
    { a: -40, live: true },
    { a: 35, live: modules === 'live' },
    { a: 135, live: modules === 'live' },
    { a: 220, live: false },
  ];

  return (
    <div
      style={{
        position: 'relative',
        width,
        height,
        background: C.ground,
        border: `1px solid ${C.ring}`,
        borderRadius: 'var(--osd-radius)',
        overflow: 'hidden',
        ...plateStyle,
      }}
    >
      {flash ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            boxShadow: `inset 0 0 110px ${C.danger}`,
            opacity: 0.55,
            pointerEvents: 'none',
          }}
        />
      ) : null}
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {[90, 165, 240].map((r) => (
          <circle key={r} cx={cx} cy={cy} r={r * scale} fill="none" stroke={C.ringFaint} strokeWidth={1} />
        ))}
        <circle cx={cx} cy={cy} r={295 * scale} fill="none" stroke={C.ring} strokeWidth={1} strokeDasharray="6 6" />

        {mods.map((m) => {
          const [x, y] = polar(cx, cy, 165 * scale, m.a);
          return (
            <g key={m.a}>
              <rect
                x={x - 5}
                y={y - 5}
                width={10}
                height={10}
                fill={m.live ? C.surface : 'none'}
                stroke={m.live ? 'var(--osd-accent)' : C.muted}
                strokeWidth={1}
              />
              {m.live ? <circle cx={x} cy={y} r={2} fill="var(--osd-accent)" /> : null}
            </g>
          );
        })}

        <polygon
          points={poly(cx, cy, 34 * scale, 6, 30)}
          fill={C.surface}
          stroke={C.ivory}
          strokeWidth={1.5}
        />
        <polygon
          points={poly(cx, cy, 42 * scale, 6, 30)}
          fill="none"
          stroke={C.muted}
          strokeWidth={1}
        />

        <Glyph x={0.26 * width} y={0.22 * height} r={12 * scale} n={3} health={0.8} rot={40} />
        <Glyph x={0.72 * width} y={0.28 * height} r={13 * scale} n={3} health={0.45} rot={210} />
        <Glyph x={0.35 * width} y={0.77 * height} r={16 * scale} n={4} health={0.6} shield rot={15} />
        <Glyph x={0.79 * width} y={0.7 * height} r={10 * scale} n={3} health={0.2} rot={-60} />
        <Glyph x={0.62 * width} y={0.13 * height} r={18 * scale} n={6} health={0.9} ghost rot={0} />

        {leak ? (
          <g>
            <path
              d={`M ${0.26 * width} ${0.22 * height} L ${cx - 46 * scale} ${cy - 34 * scale}`}
              stroke={C.danger}
              strokeWidth={2}
              strokeDasharray="7 6"
              fill="none"
            />
            <polygon
              points={`${cx - 46 * scale},${cy - 34 * scale} ${cx - 58 * scale},${cy - 40 * scale} ${cx - 50 * scale},${cy - 24 * scale}`}
              fill={C.danger}
            />
          </g>
        ) : null}

        {swap ? (
          <circle
            cx={polar(cx, cy, 165 * scale, -40)[0]}
            cy={polar(cx, cy, 165 * scale, -40)[1]}
            r={16}
            fill="none"
            stroke="var(--osd-accent)"
            strokeWidth={1}
            strokeDasharray="4 3"
          />
        ) : null}
      </svg>

      <div style={{ position: 'absolute', left: 16, bottom: 14, fontFamily: MONO, fontSize: 12, color: C.muted }}>
        {leak ? 'leak path' : 'spawn rim · module orbits'}
      </div>
      <div style={{ position: 'absolute', right: 16, bottom: 14, fontFamily: MONO, fontSize: 12, color: C.muted }}>
        glyph: vertex count · nose · health arc
      </div>
    </div>
  );
}
