import { useSlidePageNumber } from '@open-slide/core';
import { C } from '../theme';

export default function Footer() {
  const { current, total } = useSlidePageNumber();
  return (
    <div
      style={{
        position: 'absolute',
        left: 120,
        right: 120,
        bottom: 34,
        display: 'flex',
        justifyContent: 'space-between',
        fontSize: 22,
        letterSpacing: '0.16em',
        color: C.muted,
      }}
    >
      <span>harness-td · design sketchbook</span>
      <span>
        {String(current).padStart(2, '0')} / {String(total).padStart(2, '0')}
      </span>
    </div>
  );
}
