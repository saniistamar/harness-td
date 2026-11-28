import type { Page } from '@open-slide/core';
import Frame from '../../harness-td-pie/components/Frame';
import Head from '../../harness-td-pie/components/Head';
import Margin from '../../harness-td-pie/components/Margin';
import Spread from '../../harness-td-pie/components/Spread';
import Footer from '../components/Footer';
import { C, DISPLAY, MONO, base, labelStyle, proseStyle } from '../theme';

const BEATS: Array<{ time: string; kind: string; line: string; answer: string; hot?: boolean; you?: boolean }> = [
	{ time: '05:36', kind: 'read', line: '› htdctl state', answer: 'wave 05 · integrity 82. The world was already running.', hot: true },
	{ time: '06:16', kind: 'write', line: '› htdctl load 1 guard.json', answer: 'accepted · staged 18/24 · applies tick 7540.' },
	{ time: '06:48', kind: 'world', line: 'wave 05 leaks ×3', answer: 'the journal carries it; nothing rolls back.' },
	{ time: '08:41', kind: 'write', line: '› htdctl buy energy.II', answer: 'refused · E_POOR · 4 credits short.', hot: true },
	{ time: '—', kind: 'you', line: '+ a line to skills/program.md', answer: "the agent's next turn reads it; the world never paused.", you: true },
	{ time: '11:12', kind: 'world', line: 'wave 06 clear', answer: 'split 10:03 · the stopwatch keeps.' },
];

const Loop: Page = () => (
	<div style={base}>
		<Head
			kicker='05 · THE LOOP'
			title='the world does not wait'
			lede='A session as a log: the agent turns, the world answers, and the one thing the human changes while it runs. Even steps, not a scale.'
		/>
		<Spread
			frame={
				<Frame tag='THE LOOP 05 — ONE SESSION'>
					<div style={{ height: '100%', boxSizing: 'border-box', padding: '26px 26px 18px', display: 'flex', flexDirection: 'column' }}>
						<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderBottom: `1px solid ${C.ring}`, paddingBottom: 10, marginBottom: 2 }}>
							<span style={{ ...labelStyle, fontSize: 10 }}>one session · even steps, not a scale</span>
							<span style={{ fontFamily: MONO, fontSize: 12, color: C.muted }}>
								stopwatch <span style={{ color: C.ivory }}>05:36</span> · the world keeps
							</span>
						</div>
						{BEATS.map((beat, index) => (
							<div
								key={`${beat.time}-${beat.line}`}
								style={{
									display: 'grid',
									gridTemplateColumns: '96px 1fr',
									columnGap: 22,
									borderTop: index === 0 ? 'none' : `1px solid ${C.ringFaint}`,
									padding: '11px 0',
								}}
							>
								<div
									style={{
										fontFamily: MONO,
										fontSize: 15,
										lineHeight: '20px',
										color: beat.you ? C.muted : beat.hot ? 'var(--osd-accent)' : C.ivory,
										textAlign: 'right',
										paddingTop: 2,
									}}
								>
									{beat.time}
								</div>
								<div style={{ position: 'relative', borderLeft: `1px solid ${C.ring}`, paddingLeft: 24 }}>
									<span
										style={{
											position: 'absolute',
											left: -4,
											top: 6,
											width: 7,
											height: 7,
											background: beat.you ? 'transparent' : beat.hot ? 'var(--osd-accent)' : C.ivory,
											border: beat.you ? `1px dashed ${C.muted}` : 'none',
											boxSizing: 'border-box',
										}}
									/>
									<div style={{ ...labelStyle, fontSize: 9.5, color: beat.you ? 'var(--osd-accent)' : C.muted }}>{beat.kind}</div>
									<div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 5 }}>
										<span
											style={{
												fontFamily: MONO,
												fontSize: 13,
												color: beat.you ? 'var(--osd-accent)' : C.ivory,
												border: beat.you ? `1px dashed ${C.ring}` : 'none',
												background: beat.you ? 'transparent' : C.node,
												padding: beat.you ? '2px 8px' : '2px 8px',
												borderRadius: 2,
											}}
										>
											{beat.line}
										</span>
										<span style={{ ...proseStyle, fontSize: 14.5, color: C.muted }}>{beat.answer}</span>
									</div>
								</div>
							</div>
						))}
						<div style={{ marginTop: 'auto', borderTop: `1px solid ${C.ring}`, paddingTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
							<span style={{ fontFamily: DISPLAY, fontSize: 24, fontWeight: 600 }}>the seat's job is the honest read.</span>
							<span style={{ fontFamily: MONO, fontSize: 10.5, color: C.muted }}>the world keeps its own time</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind='■ true today'>
				The world runs at 20 Hz while the agent thinks; a read is a slice of a running world. The stopwatch never
				counts a pause.
			</Margin>
			<Margin kind='□ proposed · the turn'>
				A turn is a shell call; the answer is a stamped ticket. The daemon keeps one socket open, so the pause
				between calls disappears; the journal is the shared record.
			</Margin>
			<Margin kind='▨ open'>
				The daemon's idle exit and the socket's lifetime; whether the seat ever holds the world open on purpose.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Loop;
