import type { ReactNode } from 'react';
import { C } from '../theme';

type GuideProps = {
  x: number;
  y: number;
  length: number;
  vertical?: boolean;
};

export function Guide({ x, y, length, vertical = false }: GuideProps) {
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: vertical ? 0 : length,
        height: vertical ? length : 0,
        borderTop: vertical ? undefined : `1px dashed ${C.ring}`,
        borderLeft: vertical ? `1px dashed ${C.ring}` : undefined,
      }}
    />
  );
}

type GhostProps = {
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
};

export function Ghost({ x, y, w, h, label }: GhostProps) {
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: w,
        height: h,
        border: `1px dashed ${C.ring}`,
        borderRadius: 'var(--osd-radius)',
        opacity: 0.6,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: '"Spline Sans Mono", ui-monospace, monospace',
        fontSize: 13,
        color: C.muted,
        letterSpacing: '0.08em',
      }}
    >
      {label}
    </div>
  );
}

type TagProps = {
  x: number;
  y: number;
  children: ReactNode;
  color?: string;
};

export function Tag({ x, y, children, color = C.muted }: TagProps) {
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        fontFamily: '"Spline Sans Mono", ui-monospace, monospace',
        fontSize: 13,
        lineHeight: 1.4,
        letterSpacing: '0.08em',
        color,
      }}
    >
      {children}
    </div>
  );
}
