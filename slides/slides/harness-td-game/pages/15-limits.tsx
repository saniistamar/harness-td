import type { Page } from '@open-slide/core';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, monoStyle } from '../theme';

const ROWS = [
	['enemies deal damage over time', 'contact removes the enemy · its authored leak value leaves integrity'],
	['you repair the tower', 'no repair · at zero, integrity refills and the wave re-plans'],
	['enemies damage modules', 'enemies never target modules'],
	['the world runs while away', 'the world freezes · no offline progress'],
	['incremental means offline accrual', 'incremental means the tree and the endless wave ladder · the world freezes'],
	['the browser edits programs', 'the browser reads · the agent loads through the public API'],
	['the agent runs inside the game', 'the agent is a player outside · no runtime, no transcript'],
	['a wave is a fixed timer', 'a wave is planned at the boundary over slot cooldowns · the stopwatch is the clock'],
	['you can stay on a wave on purpose', 'staying is unprofitable, not blocked · leaks bite, a death costs time, the clear gates the wave end'],
	['later waves pay more', 'bounty is flat: a kill pays points / 2 · income grows with the budget alone'],
] as const;

const Limits: Page = () => (
	<div style={base}>
		<Head
			kicker="15 · the limits"
			title="what the game does not do"
			lede="Rules that were considered and stood out. The sketch must not promise them as pending features."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 15 — STOOD OUT">
					<div style={{ padding: '18px 24px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
						{ROWS.map(([claim, truth], i) => (
							<div key={claim} style={{ display: 'grid', gridTemplateColumns: '1fr 34px 1.4fr', gap: 9, alignItems: 'center', padding: '13px 0', borderTop: i === 0 ? undefined : `1px solid ${C.ring}` }}>
								<span style={{ fontFamily: DISPLAY, fontSize: 21, color: C.muted, textDecoration: 'line-through' }}>{claim}</span>
								<span style={{ fontFamily: MONO, fontSize: 16, color: C.danger }}>×</span>
								<span style={{ display: 'flex', alignItems: 'baseline', ...monoStyle, fontSize: 11, color: 'var(--osd-accent)' }}>
									{truth}
								</span>
							</div>
						))}
					</div>
				</Frame>
			}
		>
			<Margin kind="rule">
				The wave restart, the no-repair rule and the no-module-damage rule hold. The fixed timer, the
				pay rise and the profit of staying on a wave are out.
			</Margin>
			<Margin kind="rule">
				The browser is read-only and the world is attended-time only. The agent stays outside the
				system; the cards stay on the table. The label is incremental, not idle: the ladder is the
				tree and the wave, and the world freezes when unwatched.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Limits;
