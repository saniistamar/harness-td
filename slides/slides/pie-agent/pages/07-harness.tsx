import type { Page } from '@open-slide/core';
import Frame from '../../harness-td-pie/components/Frame';
import Head from '../../harness-td-pie/components/Head';
import Margin from '../../harness-td-pie/components/Margin';
import Spread from '../../harness-td-pie/components/Spread';
import Footer from '../components/Footer';
import { C, DISPLAY, MONO, base, labelStyle, plateStyle, proseStyle } from '../theme';

const TREE: Array<{ path: string; note: string; indent: number }> = [
	{ path: 'pie/', note: '', indent: 0 },
	{ path: 'APPEND_SYSTEM.md', note: "the seat's voice", indent: 1 },
	{ path: 'settings.json', note: '{} · your dials', indent: 1 },
	{ path: 'skills/', note: '', indent: 1 },
	{ path: 'htdctl/SKILL.md', note: 'the door · the stamp · the channel', indent: 2 },
	{ path: 'program/SKILL.md', note: 'the node language · the pool', indent: 2 },
	{ path: 'launch', note: 'the seat: ~/.pie · ~/pie', indent: 1 },
	{ path: 'VERSION', note: 'the seed update compares', indent: 1 },
];

const CodeCard = ({ label, lines }: { label: string; lines: Array<[string, string?]> }) => (
	<div style={{ ...plateStyle, background: C.node, padding: '12px 16px' }}>
		<div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.16em', textTransform: 'uppercase', color: C.muted }}>{label}</div>
		<pre style={{ margin: '8px 0 0', fontFamily: MONO, fontSize: 12.5, lineHeight: '21px', color: C.ivory, whiteSpace: 'pre-wrap' }}>
			{lines.map(([text, tone]) => (
				<div key={text} style={{ color: tone ? (tone === 'accent' ? 'var(--osd-accent)' : C.muted) : C.ivory }}>
					{text}
				</div>
			))}
		</pre>
	</div>
);

const Harness: Page = () => (
	<div style={base}>
		<Head
			kicker='06 · THE HARNESS'
			title='batteries included, not opinionated'
			lede='The distro ships a voice, two skills and a launcher. Everything else is yours to rewrite — that is the second game.'
		/>
		<Spread
			frame={
				<Frame tag='THE HARNESS 06 — THE DISTRO TREE'>
					<div style={{ height: '100%', boxSizing: 'border-box', padding: 24, display: 'flex', gap: 28 }}>
						<div style={{ width: 540, display: 'flex', flexDirection: 'column' }}>
							<div style={{ ...labelStyle, fontSize: 11 }}>what ships</div>
							<div style={{ marginTop: 12 }}>
								{TREE.map((entry) => (
									<div
										key={entry.path}
										style={{
											display: 'flex',
											justifyContent: 'space-between',
											alignItems: 'baseline',
											borderTop: `1px solid ${C.ringFaint}`,
											padding: '5px 0',
										}}
									>
										<span style={{ fontFamily: MONO, fontSize: 14.5, color: entry.note ? C.ivory : 'var(--osd-accent)', paddingLeft: entry.indent * 18 }}>
											{entry.path}
										</span>
										<span style={{ fontFamily: MONO, fontSize: 10.5, color: C.muted, textAlign: 'right' }}>{entry.note}</span>
									</div>
								))}
							</div>
							<div style={{ ...plateStyle, padding: '14px 16px', marginTop: 18 }}>
								<div style={{ ...labelStyle, fontSize: 10 }}>the voice</div>
								<div style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: 600, lineHeight: 1.2, marginTop: 6 }}>
									the agent plays; you keep the seat.
								</div>
								<div style={{ fontFamily: MONO, fontSize: 10, color: C.muted, marginTop: 8 }}>one sentence · the rest is the agent's</div>
							</div>
							<div style={{ ...plateStyle, padding: '14px 16px', marginTop: 14 }}>
								<div style={{ ...labelStyle, fontSize: 10 }}>you write</div>
								<div style={{ ...proseStyle, fontSize: 15, marginTop: 6 }}>
									a skill · a prompt · a view · a script. The agent's play changes with the seat.
								</div>
							</div>
							<div style={{ marginTop: 'auto', fontFamily: MONO, fontSize: 10.5, color: C.muted }}>built · 024</div>
						</div>
						<div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
							<CodeCard
								label='skills/program.md'
								lines={[
									['a module is a node program.', 'muted'],
									['load it: htdctl load <module> <file>.'],
									['a refusal is a row: read the code.', 'muted'],
									['', 'muted'],
									['one file · no strategy', 'muted'],
								]}
							/>
							<CodeCard
								label='skills/htdctl.md'
								lines={[
									['state --board · catalog · journal', 'muted'],
									['load · place · remove · buy · post · reset'],
									['every read ends in a stamp.', 'muted'],
								]}
							/>
							<div style={{ ...plateStyle, padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
								<span style={{ fontFamily: MONO, fontSize: 11, color: C.muted }}>launch</span>
								<span style={{ fontFamily: MONO, fontSize: 12.5, color: C.ivory }}>PI_CODING_AGENT_DIR=~/.pie pi</span>
							</div>
							<div style={{ ...plateStyle, padding: '12px 16px' }}>
								<div style={{ ...labelStyle, fontSize: 10 }}>the player workspace</div>
								<div style={{ fontFamily: MONO, fontSize: 11.5, color: C.muted, marginTop: 6, lineHeight: '20px' }}>
									your files · your notes · your views
									<br />
									the repo's AGENTS.md never enters
								</div>
							</div>
							<div style={{ ...plateStyle, padding: '12px 16px', marginTop: 'auto' }}>
								<div style={{ ...labelStyle, fontSize: 10 }}>not in the box</div>
								<div style={{ fontFamily: MONO, fontSize: 11.5, color: C.muted, marginTop: 6, lineHeight: '20px' }}>
									no strategy · no preset builds · no scoring · no editor
								</div>
							</div>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind='built · the minimal set'>
				A voice, two skills, a launcher and a player workspace. No preset builds, no scoring, no playbook the
				agent must follow. The minimal set exists to be replaced.
			</Margin>
			<Margin kind='built · the second game'>
				The human edits the seat while the agent plays. That authorship is the point: the harness is the one
				part of the game the player writes in a language of their own.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Harness;
