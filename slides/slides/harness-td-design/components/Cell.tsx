import { C } from '../theme';

type CellProps = {
  value: string;
  size?: number;
  width?: number;
  amber?: boolean;
};

export default function Cell({ value, size = 88, width = 120, amber = false }: CellProps) {
  return (
    <div
      style={{
        width,
        height: size,
        boxSizing: 'border-box',
        background: C.surface,
        border: `1px solid ${C.ring}`,
        borderRadius: 'var(--osd-radius)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'var(--osd-font-display)',
        fontSize: Math.round(size * 0.62),
        fontWeight: 700,
        letterSpacing: '0.08em',
        color: amber ? 'var(--osd-accent)' : 'var(--osd-text)',
        boxShadow: 'inset 0 -6px 0 rgba(0,0,0,0.35)',
      }}
    >
      {value}
    </div>
  );
}
