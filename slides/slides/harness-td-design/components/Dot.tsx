import { C } from '../theme';

type DotProps = {
  x: number;
  y: number;
  shield?: boolean;
};

export default function Dot({ x, y, shield = false }: DotProps) {
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: shield ? 26 : 20,
        height: shield ? 26 : 20,
        borderRadius: shield ? 4 : '50%',
        background: shield ? C.ivory : 'var(--osd-accent)',
        opacity: 0.8,
      }}
    />
  );
}
