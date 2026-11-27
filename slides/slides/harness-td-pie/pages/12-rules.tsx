import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, monoStyle } from '../theme';

const RULES = [
	['CONTACT', 'the enemy is removed · its authored leak value leaves integrity'],
	['ZERO', 'integrity refills to 100 · the wave re-plans with a fresh nonce · nothing rolls back · the clock keeps running'],
	['LOAD', 'a valid program applies at the next tick · a refused one leaves the old'],
	['LANE', 'the wave is planned at the boundary over slot cooldowns · the plan is hidden until each spawn fires'],
	['BOUNTY', 'a kill pays the enemy’s points over two · no pay rise per wave · the wave pays out at most half its budget'],
	['ENERGY', 'every node draws from one shared cap · over cap is refused'],
] as const;

const Rules: Page = () => (
	<div style={base}>
		<Head
			kicker="11 · the rules card"
			title="six rules, in the skin"
			lede="Short enough to read from a distance. Every statement here is a rule the design proposes; the drawing is the only settled part."
		/>
		<Spread
			frame={
				<Frame tag="LANGUAGE 04 — RULE PLATES">
					<div style={{ padding: '20px 28px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 12 }}>
						{RULES.map(([name, text], i) => (
							<div key={name} style={{ display: 'grid', gridTemplateColumns: '160px 1fr', gap: 18, alignItems: 'center', borderTop: i === 0 ? undefined : `1px solid ${C.ring}`, padding: '13px 0' }}>
								<span style={{ fontFamily: MONO, fontSize: 16, letterSpacing: '0.12em', color: 'var(--osd-accent)' }}>{name}</span>
								<span style={{ display: 'flex', alignItems: 'baseline' }}>
									<Claim kind="proposed" />
									<span style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: 600 }}>{text}</span>
								</span>
							</div>
						))}
						<div style={{ flex: 1 }} />
						<div style={{ ...monoStyle, fontSize: 11, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 9 }}>
							<Claim kind="proposed" />the load comes from the steered agent, not from this screen
						</div>
						<div style={{ ...monoStyle, fontSize: 12, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 9 }}>
							mechanics in detail: harness-td-game · this deck says only what the screen must show
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="screen" cite="harness-td-pie · this spread">
				<Claim kind="proposed" />
				The rule plates use the warm palette and the display face. They are copy, not a new system.
			</Margin>
			<Margin kind="rule" cite="harness-td/019 D1; harness-td/019 D3; harness-td/015 D1">
				<Claim kind="proposed" />
				Contact, restart, load, lane, bounty and energy are the six rules a spectator needs. The fixed
				timer, the pay rise and the no-upgrades limit retire.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Rules;
