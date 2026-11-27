import type { Page } from '@open-slide/core';
import { content } from '../../data';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

// The module's tick quantum (htd-spacetime snapshot.rs; not part of data/game).
const TICK_MS = 50;
const W1 = content.waves.anchors[0];
const COOLDOWN = content.waves.cooldownTicks;
const COOLDOWN_S = (COOLDOWN * TICK_MS) / 1000;

const STEPS = [
	{ tag: 'PLAYER', title: 'steers', note: 'outside the browser' },
	{ tag: 'AGENT', title: 'queries · acts', note: 'a player through the public API' },
	{ tag: 'WORLD', title: 'spends points', note: 'the wave AI plans the wave at the boundary' },
	{ tag: 'JOURNAL', title: 'records', note: 'system facts + agent prose' },
	{ tag: 'BROWSER', title: 'watches', note: 'read-only · no controls' },
] as const;

const Premise: Page = () => (
	<div style={base}>
		<Head
			kicker="01 · premise"
			title="the tower is a program"
			lede="Waves are point budgets spent by a squad AI. The agent plays through the public API. The browser only watches. This document is the argument."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 01 — THE LOOP">
					<div style={{ padding: '22px 26px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 18 }}>
						<div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
							{STEPS.map((step, i) => (
								<div key={step.tag} style={{ display: 'flex', alignItems: 'stretch', flex: 1, minWidth: 0 }}>
									<div style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.surface, padding: '12px 13px', minWidth: 0 }}>
										<div style={{ fontFamily: MONO, fontSize: 13, letterSpacing: '0.14em', color: C.muted }}>{step.tag}</div>
										<div style={{ fontFamily: DISPLAY, fontSize: 27, fontWeight: 600, marginTop: 6 }}>{step.title}</div>
										<div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 6 }}>{step.note}</div>
									</div>
									{i < STEPS.length - 1 ? (
										<span style={{ fontFamily: MONO, fontSize: 20, color: C.muted, alignSelf: 'center', padding: '0 4px' }}>→</span>
									) : null}
								</div>
							))}
						</div>
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 14, display: 'flex', alignItems: 'baseline', gap: 12 }}>
							<span style={{ ...labelStyle, fontSize: 11 }}>a wave is a budget</span>
							<span style={{ ...monoStyle, fontSize: 14, color: C.ivory }}>
								w{W1.wave} · {W1.budget} points · {W1.slots} slots · each slot cools down {COOLDOWN} ticks ({COOLDOWN_S} s)
							</span>
							<span style={{ ...monoStyle, fontSize: 11, color: C.muted, marginLeft: 'auto' }}>
								the plan is hidden until each spawn fires
							</span>
						</div>
						<div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
							{[
								['points', 'a wave’s challenge budget; the planner buys squads within it'],
								['slots', 'the spawn opportunities; a spawn spends one slot and starts its cooldown'],
								['squads', 'premade formations; the planner picks a multiset at the boundary'],
							].map(([name, note]) => (
								<div key={name} style={{ border: `1px solid ${C.ring}`, background: C.node, padding: '12px 14px' }}>
									<div style={{ fontFamily: DISPLAY, fontSize: 24, fontWeight: 600 }}>{name}</div>
									<div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 5 }}>{note}</div>
								</div>
							))}
						</div>
						<div style={{ flex: 1 }} />
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 12, display: 'flex', justifyContent: 'space-between', gap: 18 }}>
							<span style={{ ...monoStyle, fontSize: 12, color: C.muted }}>
								<Claim kind="proposed" />the point-budget ruleset replaces the fixed wave curve
							</span>
							<span style={{ ...monoStyle, fontSize: 12, color: 'var(--osd-accent)' }}>
								the world reads the defense, never the author
							</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/014 D1">
				<Claim kind="proposed" />
				The agent is a player outside the system. It reads public state and takes public actions; the
				world holds no agent runtime and never reads a transcript.
			</Margin>
			<Margin kind="source" cite="AGENTS.md § The hard barrier; docs/architecture.md § The appliance">
				<Claim kind="settled" />
				The authoritative game runs in the SpacetimeDB module on the sprite. A sprite may change
				freely; it cannot corrupt the game. The browser is read-only.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Premise;
