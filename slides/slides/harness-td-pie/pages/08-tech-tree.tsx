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
	['energy', 'cap +2 / +4 / +6 · tier ladder', 'deeper defense'],
	['modules', 'cap +1 · tier ladder, bound 4', 'wider field'],
	['weapons', 'families + variants', 'richer answers'],
	['utility', 'value.if · target · decide', 'sharper language'],
] as const;

const TechTreeScreen: Page = () => (
	<div style={base}>
		<Head
			kicker="07 · the tech tree screen"
			title="the run’s shape, visible"
			lede="The tree is a read-only screen. Owned is filled, available hollow, locked dashed. The cap ladders repeat: geometric prices against linear income wall them by design. The agent buys through the public action; the browser watches the credits and the caps."
		/>
		<Spread
			frame={
				<Frame tag="SCREEN 04 — THE TECH TREE">
					<div style={{ height: '100%', boxSizing: 'border-box', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
						<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '6px 12px', display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 10, color: C.muted }}>
							<span>world · harness-td</span>
							<span>credits · 76</span>
							<span>energy cap · 20 · modules · 5</span>
							<span style={{ color: 'var(--osd-accent)' }}>read-only</span>
						</div>
						<div style={{ flex: 1, minHeight: 0, border: `1px solid ${C.ring}`, background: C.surface, padding: 8 }}>
							<TechTree />
						</div>
						<div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 8 }}>
							<div style={{ border: `1px solid var(--osd-accent)`, background: C.node, padding: '9px 12px' }}>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
									<span style={{ ...labelStyle, fontSize: 9 }}><Claim kind="proposed" />selected · energy II</span>
									<span style={{ fontFamily: MONO, fontSize: 12, color: 'var(--osd-accent)', marginLeft: 'auto' }}>35c</span>
								</div>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 4 }}>
									<span style={{ fontFamily: DISPLAY, fontSize: 24, fontWeight: 600 }}>energy II</span>
									<span style={{ ...monoStyle, fontSize: 11, color: C.ivory }}>cap +4 · shared</span>
									<span style={{ ...monoStyle, fontSize: 9, color: C.muted, marginLeft: 'auto' }}>requires energy I · persists through a tower death · the tier ladder doubles from 40</span>
								</div>
								<div style={{ ...monoStyle, fontSize: 9, color: C.muted, marginTop: 5 }}>
									the agent buys · the browser reads · a refused purchase debits nothing
								</div>
							</div>
							<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '9px 12px' }}>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
									<span style={{ ...labelStyle, fontSize: 9 }}>branches</span>
									<span style={{ ...monoStyle, fontSize: 9, color: C.muted, marginLeft: 'auto' }}>one wallet · credits 76</span>
								</div>
								<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginTop: 5 }}>
									{BRANCHES.map(([name, effect, feel]) => (
										<div key={name} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 4 }}>
											<div style={{ fontFamily: MONO, fontSize: 10, color: 'var(--osd-accent)' }}>{name}</div>
											<div style={{ ...monoStyle, fontSize: 9, color: C.ivory, marginTop: 1 }}>{effect}</div>
											<div style={{ ...monoStyle, fontSize: 8.5, color: C.muted, marginTop: 1 }}>{feel}</div>
										</div>
									))}
								</div>
							</div>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="screen" cite="harness-td/014 D4; htd-web/DESIGN.md § Shapes">
				<Claim kind="proposed" />
				The tree uses the same shape language as the roster: filled owned, hollow available, dashed
				locked. No new hue. The screen is a reading surface, not a purchase surface.
			</Margin>
			<Margin kind="rule" cite="harness-td/018 D3; harness-td/018 R62">
				<Claim kind="proposed" />
				Energy cap, module cap, weapon unlocks and utility nodes share one credit wallet. Purchases
				persist through a wave clear and through a tower death — nothing rolls back; reset_world
				starts a new run and re-owns the kit. The tier ladders double per tier: energy unbounded,
				modules bounded at four.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default TechTreeScreen;
