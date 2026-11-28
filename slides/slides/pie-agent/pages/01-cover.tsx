import type { Page } from '@open-slide/core';
import Frame from '../../harness-td-pie/components/Frame';
import Footer from '../components/Footer';
import Terminal from '../components/Terminal';
import { C, DISPLAY, MONO, base, kickerStyle, labelStyle, plateStyle, proseStyle } from '../theme';

const TURN = [
	{ who: 'you', tone: 'ivory', text: 'the world is leaking. read it, then fix the guard.' },
	{ who: 'agent', tone: 'accent', text: 'reading.' },
	{ who: '', tone: 'muted', text: '  › htdctl state --board' },
	{ who: '', tone: 'muted', text: '    wave 05 · integrity 82 · credits 76 · approach 158°' },
	{ who: 'agent', tone: 'accent', text: 'the guard has no target. rewriting the graph.' },
	{ who: '', tone: 'muted', text: '  › htdctl load 1 guard.json' },
	{ who: '', tone: 'danger', text: '    refused · E_CYCLE · target feeds fire and decide' },
	{ who: '', tone: 'muted', text: '    stage · old program still live' },
	{ who: 'agent', tone: 'accent', text: 'the cycle is mine. loading the fixed graph.' },
	{ who: '', tone: 'muted', text: '  › htdctl load 1 guard.json' },
	{ who: '', tone: 'ivory', text: '    accepted · staged 18/24 · applies tick 6760' },
	{ who: '', tone: 'accent', text: '  ▌' },
];

const Cover: Page = () => (
	<div style={base}>
		<div style={kickerStyle}>CONCEPT · 2026-11-28</div>
		<h1
			style={{
				fontFamily: DISPLAY,
				fontSize: 96,
				fontWeight: 700,
				lineHeight: 1,
				margin: '18px 0 0',
				textTransform: 'lowercase',
			}}
		>
			pie agent
		</h1>
		<p style={{ ...proseStyle, fontSize: 24, maxWidth: 1180, margin: '16px 0 0' }}>
			The player's seat. The agent plays the world through one command line; the state arrives as text, stamped
			with the world's time. The harness is the part you own.
		</p>

		<div style={{ display: 'flex', gap: 34, marginTop: 26, flex: 1, minHeight: 0 }}>
			<div style={{ width: 1232, height: '100%' }}>
				<Frame tag='THE SEAT 00 — A FIRST TURN'>
					<div style={{ height: '100%', boxSizing: 'border-box', padding: 22, display: 'flex' }}>
						<Terminal command='a session' tick='6758' clock='05:38' age='9 ms' style={{ width: 1000, margin: '0 auto' }}>
							<pre style={{ margin: 0, fontFamily: MONO, fontSize: 15, lineHeight: '28px', whiteSpace: 'pre-wrap' }}>
								{TURN.map((line) => (
									<div key={`${line.who}-${line.text}`}>
										{line.who ? (
											<>
												<span style={{ color: line.who === 'agent' ? 'var(--osd-accent)' : C.ivory }}>{line.who}</span>
												<span style={{ color: C.muted }}> › </span>
											</>
										) : null}
										<span
											style={{
												color:
													line.tone === 'danger' ? C.danger : line.tone === 'accent' ? 'var(--osd-accent)' : line.tone === 'ivory' ? C.ivory : C.muted,
											}}
										>
											{line.text}
										</span>
									</div>
								))}
							</pre>
							<div style={{ marginTop: 'auto', fontFamily: MONO, fontSize: 11, color: C.muted }}>
								the human's line · the agent's turn · the door's answer · demo values
							</div>
						</Terminal>
					</div>
				</Frame>
			</div>

			<div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
				<div style={{ ...plateStyle, padding: 18 }}>
					<div style={labelStyle}>what this is</div>
					<p style={{ ...proseStyle, fontSize: 17, margin: '8px 0 0' }}>
						A concept sketch for the player's seat: the terminal, the agent at work, the text board the game
						arrives as. Readings and values are demo material.
					</p>
				</div>
				<div style={{ ...plateStyle, padding: 18 }}>
					<div style={labelStyle}>the marks</div>
					<div style={{ ...proseStyle, fontSize: 16, marginTop: 10, lineHeight: 1.5 }}>
						<div>
							<span style={{ color: C.ivory }}>■</span> true of the game today
						</div>
						<div style={{ marginTop: 4 }}>
							<span style={{ color: C.ivory }}>□</span> this sketch proposes it
						</div>
						<div style={{ marginTop: 4 }}>
							<span style={{ color: C.ivory }}>▨</span> a decision left open
						</div>
					</div>
				</div>
				<div style={{ ...plateStyle, padding: 18 }}>
					<div style={labelStyle}>the door</div>
					<p style={{ ...proseStyle, fontSize: 16, margin: '8px 0 0' }}>
						One command line, ten verbs. Any harness with a shell plays the same game — no tool bindings, no
						privileged channel.
					</p>
				</div>
				<div style={{ ...plateStyle, padding: 18, borderColor: 'var(--osd-accent)', marginTop: 'auto' }}>
					<div style={labelStyle}>the seat's line</div>
					<div style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: 600, lineHeight: 1.2, marginTop: 8 }}>
						the agent plays; you keep the seat.
					</div>
					<div style={{ fontFamily: MONO, fontSize: 11, color: C.muted, marginTop: 8 }}>□ proposed</div>
				</div>
			</div>
		</div>

		<Footer />
	</div>
);

export default Cover;
