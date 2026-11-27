import type { CSSProperties, ReactNode } from 'react';
import { C, labelStyle } from '../theme';

type FrameProps = {
  tag?: string;
  children: ReactNode;
  style?: CSSProperties;
};

// The drawing surface. Solid outer edge, a dashed construction margin, and
// a corner tag: every frame is visibly a frame, never a screenshot.
export default function Frame({ tag, children, style }: FrameProps) {
  return (
    <div
      style={{
        position: 'relative',
        flex: 1,
        minWidth: 0,
        height: '100%',
        boxSizing: 'border-box',
        border: `1px solid ${C.ring}`,
        borderRadius: 'var(--osd-radius)',
        background: C.panel,
        overflow: 'hidden',
        ...style,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 7,
          border: `1px dashed ${C.ringFaint}`,
          borderRadius: 2,
          pointerEvents: 'none',
        }}
      />
      {tag ? (
        <div
          style={{
            position: 'absolute',
            left: 16,
            top: 12,
            zIndex: 4,
            ...labelStyle,
            fontSize: 12,
            letterSpacing: '0.14em',
          }}
        >
          {tag}
        </div>
      ) : null}
      <div style={{ position: 'absolute', inset: '30px 0 0 0' }}>{children}</div>
    </div>
  );
}
