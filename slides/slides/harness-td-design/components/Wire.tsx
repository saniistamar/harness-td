import { C } from '../theme';

type WireProps = {
  x: number;
  y: number;
  length: number;
  vertical?: boolean;
};

export default function Wire({ x, y, length, vertical = false }: WireProps) {
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: vertical ? 0 : length,
        height: vertical ? length : 0,
        borderTop: vertical ? undefined : `2px solid ${C.amberDeep}`,
        borderLeft: vertical ? `2px solid ${C.amberDeep}` : undefined,
      }}
    />
  );
}
