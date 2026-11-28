import type { CSSProperties, ReactNode } from 'react';
import { C, MONO } from '../theme';
import Stamp from './Stamp';

type TerminalProps = {
	command: string;
	children: ReactNode;
	tick: string;
	clock: string;
	age: string;
	tone?: 'fresh' | 'wait' | 'slept';
	note?: string;
	style?: CSSProperties;
};

// A ticket, not a window: hairline plate, node ground, a command line and a
// stamp. No traffic lights, no title bar, no shadow — the terminal is the
// page the agent prints.
export default function Terminal({ command, children, tick, clock, age, tone = 'fresh', note = 'pie agent', style }: TerminalProps) {
	return (
		<div
			style={{
				height: '100%',
				boxSizing: 'border-box',
				background: C.node,
				border: `1px solid ${C.ring}`,
				borderRadius: 'var(--osd-radius)',
				display: 'flex',
				flexDirection: 'column',
				overflow: 'hidden',
				...style,
			}}
		>
			<div
				style={{
					display: 'flex',
					justifyContent: 'space-between',
					alignItems: 'baseline',
					padding: '9px 14px',
					borderBottom: `1px solid ${C.ring}`,
					fontFamily: MONO,
					fontSize: 12,
					letterSpacing: '0.12em',
					color: C.muted,
				}}
			>
				<span>
					<span style={{ color: 'var(--osd-accent)' }}>›</span> {command}
				</span>
				<span style={{ color: C.muted }}>{note}</span>
			</div>
			<div style={{ flex: 1, minHeight: 0, padding: '14px 16px', display: 'flex', flexDirection: 'column' }}>{children}</div>
			<div style={{ padding: '0 16px 12px' }}>
				<Stamp tick={tick} clock={clock} age={age} tone={tone} />
			</div>
		</div>
	);
}
