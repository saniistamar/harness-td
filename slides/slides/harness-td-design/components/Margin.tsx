import type { ReactNode } from 'react';
import { C, citeStyle, labelStyle, proseStyle } from '../theme';

type MarginProps = {
  kind: 'system' | 'game';
  cite: string;
  children: ReactNode;
};

export default function Margin({ kind, cite, children }: MarginProps) {
  return (
    <section style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
        <div style={{ ...labelStyle, fontSize: 12 }}>{kind}</div>
        <div style={{ ...citeStyle, textAlign: 'right' }}>{cite}</div>
      </div>
      <div style={{ ...proseStyle, marginTop: 6 }}>{children}</div>
    </section>
  );
}
