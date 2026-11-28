import type { Page } from '@open-slide/core';
import Frame from '../../harness-td-pie/components/Frame';
import Head from '../../harness-td-pie/components/Head';
import Margin from '../../harness-td-pie/components/Margin';
import Spread from '../../harness-td-pie/components/Spread';
import Footer from '../components/Footer';
import Terminal from '../components/Terminal';
import { C, MONO, base } from '../theme';

const OUTPUT = ['world harness-td · wave 05', 'integrity 82 · credits 76 · energy 18/24', 'modules 2/5 · kills 41', 'approach 158° · 18 s · plan hidden'];

const Door: Page = () => (
	<div style={base}>
		<Head
			kicker='07 · THE DOOR'
			title='the game cannot tell who plays'
			lede='No tool bindings, no privileged channel. The same text, the same verbs, the same codes — for pi, for Claude Code, for a script.'
		/>
		<Spread
			frame={
				<Frame tag='THE DOOR 07 — TWO HARNESSES, ONE OUTPUT'>
					<div style={{ height: '100%', boxSizing: 'border-box', padding: 22, display: 'flex', flexDirection: 'column' }}>
						<div style={{ display: 'flex', gap: 18, flex: 1, minHeight: 0 }}>
							{[
								{ note: 'pi · pie agent', harness: 'the seat' },
								{ note: 'claude code', harness: 'another harness' },
							].map((pane) => (
								<Terminal key={pane.note} command='htdctl state' note={pane.note} tick='6720' clock='05:36' age='180 ms' style={{ flex: 1 }}>
									<div style={{ fontFamily: MONO, fontSize: 13, lineHeight: '26px', color: C.ivory }}>
										{OUTPUT.map((line) => (
											<div key={line}>{line}</div>
										))}
									</div>
									<div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 14, paddingTop: 10, fontFamily: MONO, fontSize: 12.5, lineHeight: '22px' }}>
										<div>
											<span style={{ color: 'var(--osd-accent)' }}>›</span> htdctl load 1 guard.json
										</div>
										<div style={{ color: C.danger }}>refused · E_CYCLE</div>
										<div style={{ color: C.muted }}>target feeds fire and decide</div>
									</div>
									<div style={{ marginTop: 12, fontFamily: MONO, fontSize: 12.5, lineHeight: '22px' }}>
										<div>
											<span style={{ color: 'var(--osd-accent)' }}>›</span> htdctl journal 2
										</div>
										<div style={{ color: C.muted }}>load accepted · module 1 · staged</div>
										<div style={{ color: C.muted }}>wave 05 leaks ×3 · integrity 76</div>
									</div>
									<div style={{ marginTop: 'auto', fontFamily: MONO, fontSize: 11, color: C.muted }}>
										{pane.harness} · the same bytes
									</div>
								</Terminal>
							))}
						</div>
						<div
							style={{
								borderTop: `1px solid ${C.ring}`,
								marginTop: 16,
								paddingTop: 12,
								fontFamily: MONO,
								fontSize: 11.5,
								color: C.muted,
								display: 'flex',
								justifyContent: 'space-between',
							}}
						>
							<span>a script · the same binary · the same text</span>
							<span style={{ color: 'var(--osd-accent)' }}>no harness is privileged</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind='■ true today'>
				The frontman allows two routes: the websocket token mint and the subscribe upgrade. Every harness rides
				the same socket, and nobody's identity reaches the world.
			</Margin>
			<Margin kind='□ proposed · the contract is stdout'>
				The CLI is the interface. Any harness that can run a command reads the world and writes to it; the
				distro is a seat, not a rule.
			</Margin>
			<Margin kind='▨ open'>
				The daemon's IPC; the distro's provider credentials under its own agent directory; the pendant footer.
				None of them changes the door.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Door;
