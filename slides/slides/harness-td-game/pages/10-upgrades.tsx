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
	['energy', 'raise the shared energy cap · repeatable tier ladder', 'the defense gets deeper'],
	['modules', 'raise the active module cap · bounded tier ladder', 'the field gets wider'],
	['weapons', 'unlock families · variants re-price the unlock', 'the answer gets richer'],
	['utility', 'unlock value.if, target modes, decide', 'the language gets sharper'],
] as const;

const Upgrades: Page = () => (
	<div style={base}>
		<Head
			kicker="10 · the upgrades"
			title="one wallet, four branches"
			lede="The tech tree is spent from the same credits that place modules. The nodes and edges are authored data; the web view is read-only. The cap ladders are repeatable: geometric prices against linear income wall them by design."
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
								<Claim kind="proposed" />purchases persist through a wave clear and through a tower death · nothing rolls back · reset_world starts a new run and re-owns the starting kit
							</span>
							<span style={{ ...monoStyle, fontSize: 10, color: 'var(--osd-accent)' }}>
								the browser reads owned · available · locked
							</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/018 D3; harness-td/018 R20">
				<Claim kind="proposed" />
				The tree is the run’s shape: one-time unlocks plus repeatable cap tiers. The energy ladder is
				unbounded (first tier 40, each next doubles); the module ladder is bounded (first tier 60,
				growth ×2, four tiers). Geometric costs against linear income wall the ladder — the wall is
				intended: the tree is the mid-game ladder, not the shop.
			</Margin>
			<Margin kind="source" cite="htd-web/DESIGN.md § Layout; harness-td/018 D2">
				<Claim kind="proposed" />
				The web screen is a read-only tree. Owned is filled, available hollow, locked dashed. The
				state language is the roster’s shape language, not a second hue. A death leaves the tree
				owned; only reset_world re-owns the kit.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Upgrades;
