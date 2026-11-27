import type { CSSProperties, ReactNode } from 'react';
import { C, MONO, labelStyle } from '../theme';

export type Col = {
	key: string;
	label: string;
	width?: number | string;
	align?: 'left' | 'center' | 'right';
};

type TableProps = {
	cols: Col[];
	rows: ReactNode[][];
	label?: string;
	compact?: boolean;
	style?: CSSProperties;
};

// The dense review table: mono header in small caps, hairline rows, fixed
// grid so every column keeps its width. Rows are plain cell arrays.
export default function Table({ cols, rows, label, compact = false, style }: TableProps) {
	const pad = compact ? '2px 8px' : '7px 8px';
	return (
		<div style={{ minWidth: 0, ...style }}>
			{label ? <div style={{ ...labelStyle, fontSize: 11, marginBottom: 8 }}>{label}</div> : null}
			<div
				style={{
					display: 'grid',
					gridTemplateColumns: cols
						.map((c) => c.width ?? '1fr')
						.map((w) => (typeof w === 'number' ? `${w}fr` : w))
						.join(' '),
					columnGap: 10,
					alignItems: 'baseline',
					borderTop: `1px solid ${C.ring}`,
					borderBottom: `1px solid ${C.ring}`,
				}}
			>
				{cols.map((c) => (
					<span
						key={c.key}
						style={{
							fontFamily: MONO,
							fontSize: 10,
							letterSpacing: '0.14em',
							textTransform: 'uppercase',
							color: C.muted,
							textAlign: c.align ?? 'left',
							padding: '6px 8px',
							borderBottom: `1px solid ${C.ring}`,
						}}
					>
						{c.label}
					</span>
				))}
				{rows.map((cells, i) =>
					cells.map((cell, j) => (
						<span
							key={`${i}.${j}`}
							style={{
								fontFamily: MONO,
								fontSize: compact ? 11 : 12.5,
								lineHeight: 1.35,
								color: j === 0 ? C.ivory : 'inherit',
								textAlign: cols[j].align ?? 'left',
								alignSelf: 'center',
								padding: pad,
								borderBottom: i === rows.length - 1 ? undefined : `1px solid ${C.ringFaint}`,
								minWidth: 0,
								overflow: 'hidden',
							}}
						>
							{cell}
						</span>
					)),
				)}
			</div>
		</div>
	);
}
