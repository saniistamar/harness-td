import type { ReactNode } from 'react';
import { FRAME_W, MARGIN_W } from '../theme';

type SpreadProps = {
  frame: ReactNode;
  children: ReactNode;
};

// The run-book spread: drawing on the left, two cited margins on the right.
// The widths are fixed so every frame is drawn on the same 1232 × ~700 field.
export default function Spread({ frame, children }: SpreadProps) {
  return (
    <div style={{ display: 'flex', gap: 34, marginTop: 24, flex: 1, minHeight: 0 }}>
      <div style={{ width: FRAME_W, height: '100%' }}>{frame}</div>
      <div
        style={{
          width: MARGIN_W,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          overflow: 'hidden',
        }}
      >
        {children}
      </div>
    </div>
  );
}
