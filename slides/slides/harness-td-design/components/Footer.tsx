import { useSlidePageNumber } from '@open-slide/core';
import { C, MONO } from '../theme';

export default function Footer() {
  const { current, total } = useSlidePageNumber();
  return (
    <div
      style={{
        position: 'absolute',
        left: 92,
        right: 92,
        bottom: 28,
        display: 'flex',
        justifyContent: 'space-between',
        fontFamily: MONO,
        fontSize: 13,
        letterSpacing: '0.1em',
        color: C.muted,
      }}
    >
      <span>harness-td · design sketchbook · a reading, not the source</span>
      <span>
        {String(current).padStart(2, '0')} / {String(total).padStart(2, '0')}
      </span>
    </div>
  );
}
