import type { CSSProperties } from 'react';
import { C, MONO } from '../theme';

type Tone = 'fresh' | 'wait' | 'slept';

type StampProps = {
	tick: string;
	clock: string;
	age: string;
	tone?: Tone;
	style?: CSSProperties;
};

const AGE: Record<Tone, string | undefined> = {
	fresh: 'var(--osd-accent)',
	wait: C.amberDeep,
	slept: C.danger,
};

// The seat's honesty: the world tick, the run's stopwatch, and the age of
// the read. Every htdctl output carries one; the age is the point.
export default function Stamp({ tick, clock, age, tone = 'fresh', style }: StampProps) {
	return (
		<div
			style={{
				borderTop: `1px solid ${C.ring}`,
				paddingTop: 7,
				display: 'flex',
				alignItems: 'baseline',
				gap: 8,
				fontFamily: MONO,
				fontSize: 12,
				letterSpacing: '0.14em',
				textTransform: 'uppercase',
				color: C.muted,
				whiteSpace: 'nowrap',
				...style,
			}}
		>
			<span>tick</span>
			<span style={{ color: C.ivory }}>{tick}</span>
			<span style={{ color: C.ring }}>·</span>
			<span>{clock}</span>
			<span style={{ color: C.ring }}>·</span>
			<span style={{ color: AGE[tone] }}>{age} ago</span>
		</div>
	);
}
