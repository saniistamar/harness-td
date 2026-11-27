import type { ReactNode } from 'react';
import { labelStyle } from '../theme';

type RowProps = {
  label: string;
  labelWidth?: number;
  children: ReactNode;
};

export default function Row({ label, labelWidth = 118, children }: RowProps) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
      <span style={{ ...labelStyle, width: labelWidth }}>{label}</span>
      {children}
    </div>
  );
}
