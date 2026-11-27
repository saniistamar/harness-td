import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import TechTree from '../components/TechTree';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const BRANCHES = [
	['energy', 'raise the shared energy cap', 'the defense gets deeper'],
	['modules', 'raise the active module cap', 'the field gets wider'],
	['weapons', 'unlock families and better variants', 'the answer gets richer'],
	['utility', 'unlock value.if, target modes, decide', 'the language gets sharper'],
] as const;

const Upgrades: Page = () => (
	<div style={base}>
		<Head
			kicker="10 · the upgrades"
			title="one wallet, four branches"
			lede="The tech tree is spent from the same credits that place modules. Every purchase is a run-scoped commitment. The nodes and edges come from the harness-td-content database; the web view is read-only."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 10 — THE TECH TREE">
					<div style={{ padding: '14px 20px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 8 }}>
						<div style={{ flex: 1, minHeight: 0 }}>
							<TechTree />
						</div>
						<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 9 }}>
							{BRANCHES.map(([name, effect, feel]) => (
								<div key={name} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 7 }}>
									<div style={{ fontFamily: DISPLAY, fontSize: 20, fontWeight: 600 }}>{name}</div>
									<div style={{ ...monoStyle, fontSize: 9, color: C.muted, marginTop: 3 }}>{effect}</div>
									<div style={{ fontFamily: MONO, fontSize: 9, color: 'var(--osd-accent)', marginTop: 3 }}>{feel}</div>
								</div>
							))}
						</div>
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 8, display: 'flex', justifyContent: 'space-between', gap: 14 }}>
							<span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>
								<Claim kind="proposed" />purchases persist across a normal wave clear · a tower death restores the wave-boundary snapshot · reset_world clears the tree
							</span>
							<span style={{ ...monoStyle, fontSize: 10, color: 'var(--osd-accent)' }}>
								the browser reads owned · available · locked
							</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/014 D4">
				<Claim kind="proposed" />
				The tree is the run’s shape. A node names its prerequisites, cost, effect and tier. The agent
				buys through the public action; the journal records the purchase. The first tree tier lands
				around wave 3–5; the tree is the mid-game ladder, not the shop. Purchases persist
				across a normal wave clear and return to the wave-boundary snapshot on a tower death.
			</Margin>
			<Margin kind="source" cite="htd-web/DESIGN.md § Layout; harness-td/014 D4">
				<Claim kind="proposed" />
				The web screen is a read-only tree. Owned is filled, available hollow, locked dashed. The
				state language is the roster’s shape language, not a second hue.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Upgrades;
