import type { Page } from '@open-slide/core';
import Frame from '../../harness-td-pie/components/Frame';
import Head from '../../harness-td-pie/components/Head';
import Margin from '../../harness-td-pie/components/Margin';
import Spread from '../../harness-td-pie/components/Spread';
import Footer from '../components/Footer';
import { C, MONO, base, labelStyle, monoStyle, plateStyle, proseStyle } from '../theme';

const VERBS: Array<{ verb: string; note: string; codes?: string }> = [
	{ verb: 'state [--board]', note: 'read the world, the board, the stamp' },
	{ verb: 'catalog <name>', note: 'read enemies, squads, weapons, nodes, tech, waves' },
	{ verb: 'journal [n]', note: 'read the run, both voices' },
	{ verb: 'load <module> <file>', note: 'stage a program', codes: 'E_MALFORMED E_TOO_LARGE E_VERSION … E_ENERGY' },
	{ verb: 'place <x> <y>', note: 'place a module', codes: 'E_FIELD E_TOWER E_POOR E_MODULE_CAP' },
	{ verb: 'remove <module>', note: 'remove a module', codes: 'E_NO_MODULE' },
	{ verb: 'buy <node>', note: 'buy a tech node', codes: 'E_NO_TECH E_OWNED E_LOCKED E_MAXED E_POOR' },
	{ verb: 'post <text>', note: 'write to the journal', codes: 'E_MALFORMED E_TOO_LARGE' },
	{ verb: 'reset', note: 'reset the world', codes: 'E_NO_WORLD' },
	{ verb: 'watch', note: 'follow the rows' },
];

const Hand: Page = () => (
	<div style={base}>
		<Head
			kicker='04 · THE HAND'
			title='one door, ten verbs'
			lede='The agent acts by writing commands, not by calling tools. Refusals are rows with codes; nothing throws, and the old program keeps running.'
		/>
		<Spread
			frame={
				<Frame tag='THE HAND 04 — THE VERB RACK AND A REFUSAL'>
					<div style={{ height: '100%', boxSizing: 'border-box', padding: 22, display: 'flex', gap: 24 }}>
						<div style={{ width: 600, display: 'flex', flexDirection: 'column' }}>
							<div style={{ ...labelStyle, fontSize: 11 }}>the verbs</div>
							<div style={{ marginTop: 10, flex: 1 }}>
								{VERBS.map((entry) => (
									<div key={entry.verb} style={{ borderTop: `1px solid ${C.ringFaint}`, padding: '4px 0' }}>
										<div style={{ fontFamily: MONO, fontSize: 13.5, color: C.ivory }}>{entry.verb}</div>
										<div style={{ fontFamily: MONO, fontSize: 10, color: C.muted, marginTop: 1 }}>{entry.note}</div>
										{entry.codes ? (
											<div style={{ fontFamily: MONO, fontSize: 9.5, color: C.danger, marginTop: 2, letterSpacing: '0.02em' }}>
												{entry.codes}
											</div>
										) : null}
									</div>
								))}
							</div>
						</div>
						<div style={{ flex: 1, ...plateStyle, background: C.node, padding: 20, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
							<div style={{ ...labelStyle, fontSize: 11 }}>a refusal, then a load</div>
							<pre
								style={{
									margin: '14px 0 0',
									fontFamily: MONO,
									fontSize: 12.5,
									lineHeight: '21px',
									color: C.ivory,
									whiteSpace: 'pre-wrap',
								}}
							>
								<span style={{ color: 'var(--osd-accent)' }}>›</span> htdctl load 1 guard.json{'\n'}
								<span style={{ color: C.danger }}>refused</span> · module 1 · load_refused{'\n'}
								<span style={{ color: C.muted }}>  E_CYCLE · target feeds fire and decide</span>
								{'\n'}
								<span style={{ color: C.muted }}>  stage · old program still live</span>
								{'\n'}
								<span style={{ color: C.muted }}>  tick 6742 · 05:37 · 12 ms ago</span>
								{'\n\n'}
								<span style={{ color: 'var(--osd-accent)' }}>›</span> htdctl load 1 guard.json{'\n'}
								accepted · module 1 · load_accepted{'\n'}
								<span style={{ color: C.muted }}>  staged · 18/24 energy · applies tick 6760</span>
								{'\n'}
								<span style={{ color: C.muted }}>  tick 6758 · 05:38 · 9 ms ago</span>
							</pre>
							<div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 16, paddingTop: 10 }}>
								<div style={{ ...labelStyle, fontSize: 10 }}>the door</div>
								<div style={{ fontFamily: MONO, fontSize: 11.5, color: C.muted, marginTop: 5 }}>cli → daemon → frontman /stdb/ → world</div>
								<div style={{ ...proseStyle, fontSize: 14, marginTop: 6 }}>
									The CLI starts the daemon; the daemon holds the socket; the world keeps running.
								</div>
							</div>
							<div style={{ marginTop: 'auto', ...monoStyle, fontSize: 11, color: C.muted }}>
								demo values · the codes are the module's
							</div>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind='□ proposed · the refusal is a row'>
				The module validates first: an invalid load journals its codes, stages nothing, debits nothing, and the
				old program keeps running. The agent reads the row and tries again.
			</Margin>
			<Margin kind='□ proposed · the hand is a shell'>
				One binary, ten verbs. A harness with a shell has the whole game; no harness gets a second door.
			</Margin>
			<Margin kind='▨ open'>
				The daemon's IPC — loopback HTTP or a socket — and the Windows parity it must keep.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Hand;
