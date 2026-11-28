import type { Page } from '@open-slide/core';
import Frame from '../../harness-td-pie/components/Frame';
import Head from '../../harness-td-pie/components/Head';
import Margin from '../../harness-td-pie/components/Margin';
import Spread from '../../harness-td-pie/components/Spread';
import Footer from '../components/Footer';
import { C, DISPLAY, MONO, base, labelStyle, plateStyle, proseStyle } from '../theme';

const READINGS: Array<{ label: string; age: string; colour: string; tick: string; clock: string; read: string }> = [
	{
		label: 'reading 01 · live',
		age: '180 ms',
		colour: 'var(--osd-accent)',
		tick: 'tick 6720',
		clock: '05:36',
		read: 'The daemon holds the socket. The world is here; act on it.',
	},
	{
		label: 'reading 02 · reconnected',
		age: '2.4 s',
		colour: C.amberDeep,
		tick: 'tick 6742',
		clock: '05:37',
		read: 'A reconnect; the rows resumed. Re-read before the next write.',
	},
	{
		label: 'reading 03 · slept',
		age: '41 s',
		colour: C.danger,
		tick: 'tick 6901',
		clock: '05:46',
		read: 'The socket slept; the world moved. Re-read before anything.',
	},
];

const StampPage: Page = () => (
	<div style={base}>
		<Head
			kicker='03 · THE STAMP'
			title='no read without its age'
			lede='The world runs between reads. Every ticket carries three numbers: the world tick, the run stopwatch, and how old the text is.'
		/>
		<Spread
			frame={
				<Frame tag='THE STAMP 03 — THREE READINGS'>
					<div
						style={{
							height: '100%',
							boxSizing: 'border-box',
							padding: 24,
							display: 'grid',
							gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
							gap: 18,
						}}
					>
						{READINGS.map((reading) => (
							<div key={reading.label} style={{ ...plateStyle, padding: 20, display: 'flex', flexDirection: 'column' }}>
								<div style={{ ...labelStyle, fontSize: 11, color: reading.colour }}>{reading.label}</div>
								<div style={{ fontFamily: DISPLAY, fontSize: 62, fontWeight: 700, lineHeight: 1, marginTop: 14, color: reading.colour }}>
									{reading.age} <span style={{ fontSize: 22, fontWeight: 600 }}>ago</span>
								</div>
								<div style={{ fontFamily: MONO, fontSize: 13, color: C.muted, marginTop: 10 }}>
									{reading.tick} · {reading.clock}
								</div>
								<div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 18, paddingTop: 14, ...proseStyle, fontSize: 17 }}>
									{reading.read}
								</div>
								<div style={{ marginTop: 'auto', fontFamily: MONO, fontSize: 11, color: C.muted }}>□ proposed reading</div>
							</div>
						))}
					</div>
				</Frame>
			}
		>
			<Margin kind='■ true today'>
				The module ticks at 20 Hz. The stopwatch is the run's elapsed ticks, and a pause never enters it: the
				world freezes, the clock does not.
			</Margin>
			<Margin kind='□ proposed · the rule'>
				No read without its age. The stamp rides every htdctl output; the age is the distance between the
				daemon's cache and the world, not a decoration.
			</Margin>
			<Margin kind='▨ open'>
				The daemon's idle lifetime and its IPC; whether a read may ever omit the age.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default StampPage;
