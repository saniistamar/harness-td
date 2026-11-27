import { C } from '../theme';

export type ClaimKind = 'settled' | 'proposed' | 'question';

type ClaimProps = {
  kind: ClaimKind;
};

// The claim mark is the deck's honesty device: what the drawing asserts,
// what it proposes, and what it only asks.
export default function Claim({ kind }: ClaimProps) {
  const question = kind === 'question';
  return (
    <span
      title={kind}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 12,
        height: 12,
        boxSizing: 'border-box',
        marginRight: 8,
        verticalAlign: 'baseline',
        position: 'relative',
        top: 1,
        border: `1px solid ${question ? 'var(--osd-accent)' : C.muted}`,
        background: kind === 'settled' ? C.ivory : 'transparent',
        fontFamily: '"Spline Sans Mono", ui-monospace, monospace',
        fontSize: 9,
        lineHeight: 1,
        color: 'var(--osd-accent)',
      }}
    >
      {question ? '?' : null}
    </span>
  );
}
