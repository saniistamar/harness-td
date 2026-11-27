import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, monoStyle } from '../theme';

const ROWS = [
	['enemies deal damage over time', 'contact removes the enemy · its authored leak value leaves integrity'],
	['you repair the tower', 'no repair · at zero, integrity refills and the wave re-plans · nothing rolls back'],
	['enemies damage modules', 'enemies never target modules'],
	['the world runs while away', 'the world freezes · no offline progress'],
	['incremental means offline accrual', 'incremental means the tree and the wave ladder · no offline progress'],
	['buy upgrades', 'upgrades exist · one wallet · a read-only tree'],
	['you rewrite programs in the browser', 'the browser reads · the agent loads through the public API'],
	['a wave is a fixed timer', 'a wave is planned at the boundary over slot cooldowns · the stopwatch is the clock'],
] as const;

const Limits: Page = () => (
	<div style={base}>
		<Head
			kicker="12 · the limits"
			title="what this skin does not say"
			lede="Eight readings the drawing must not invite. The struck line is the temptation; the amber line is the rule."
		/>
		<Spread
			frame={
				<Frame tag="LANGUAGE 05 — STRUCK THROUGH">
					<div style={{ padding: '18px 26px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
						{ROWS.map(([claim, truth], i) => (
							<div key={claim} style={{ display: 'grid', gridTemplateColumns: '1fr 34px 1.3fr', gap: 9, alignItems: 'center', padding: '13px 0', borderTop: i === 0 ? undefined : `1px solid ${C.ring}` }}>
								<span style={{ fontFamily: DISPLAY, fontSize: 22, color: C.muted, textDecoration: 'line-through' }}>{claim}</span>
								<span style={{ fontFamily: MONO, fontSize: 16, color: C.danger }}>×</span>
								<span style={{ display: 'flex', alignItems: 'baseline', ...monoStyle, fontSize: 11, color: 'var(--osd-accent)' }}>
									<Claim kind={i > 3 ? 'proposed' : 'settled'} />{truth}
								</span>
							</div>
						))}
						<div style={{ flex: 1 }} />
						<div style={{ ...monoStyle, fontSize: 11, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 9 }}>
							a skin that tells the truth about the engine beats one that invents a ruleset
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="screen" cite="harness-td-pie · this spread">
				<Claim kind="proposed" />
				The crimped edge suggests loss; it must never suggest a bite timer, a repair or a second life.
			</Margin>
			<Margin kind="rule" cite="harness-td/014 D1, D4; docs/architecture.md § The debts">
				<Claim kind="settled" />
				These are stood-out decisions in the game, not pending features. The skin must not hint they
				are coming.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Limits;
