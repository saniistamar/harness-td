import { C } from '../theme';

export const NODE_WIDTH = 210;
export const NODE_HEIGHT = 76;

type NodeChipProps = {
  label: string;
  x: number;
  y: number;
  cost: string;
  kind?: 'flow' | 'value';
  selected?: boolean;
};

export default function NodeChip({
  label,
  x,
  y,
  cost,
  kind = 'flow',
  selected = false,
}: NodeChipProps) {
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        boxSizing: 'border-box',
        background: C.node,
        border: `1px solid ${selected ? 'var(--osd-accent)' : C.ring}`,
        borderRadius: 'var(--osd-radius)',
      }}
    >
      <div
        style={{
          height: 34,
          background: kind === 'flow' ? C.flowHeader : C.valueHeader,
          paddingLeft: 12,
          display: 'flex',
          alignItems: 'center',
          fontFamily: 'var(--osd-font-display)',
          fontSize: 26,
          fontWeight: 700,
        }}
      >
        {label}
      </div>
      <div
        style={{
          height: NODE_HEIGHT - 36,
          padding: '0 12px',
          display: 'flex',
          alignItems: 'center',
          fontFamily: '"Spline Sans Mono", ui-monospace, monospace',
          fontSize: 15,
          lineHeight: 1.3,
          color: C.muted,
        }}
      >
        {kind === 'value' ? 'pure · no tick' : `next · ${cost} ticks`}
      </div>
    </div>
  );
}
