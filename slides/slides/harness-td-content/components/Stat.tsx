import type { ReactNode } from 'react';
import { C, DISPLAY, MONO } from '../theme';

type StatProps = {
	value: ReactNode;
	label: string;
	accent?: boolean;
};

// One count on the cover: the number carries the weight, the label names
// the section of the artifact it counts.
export default function Stat({ value, label, accent = false }: StatProps) {
	return (
		<div
			style={{
				border: `1px solid ${accent ? 'var(--osd-accent)' : C.ring}`,
				borderRadius: 'var(--osd-radius)',
				background: C.node,
				padding: '14px 16px',
			}}
		>
			<div
				style={{
					fontFamily: DISPLAY,
					fontSize: 56,
					fontWeight: 700,
					lineHeight: 1,
					color: accent ? 'var(--osd-accent)' : C.ivory,
				}}
			>
				{value}
			</div>
			<div
				style={{
					fontFamily: MONO,
					fontSize: 11,
					letterSpacing: '0.14em',
					textTransform: 'uppercase',
					color: C.muted,
					marginTop: 8,
				}}
			>
				{label}
			</div>
		</div>
	);
}
