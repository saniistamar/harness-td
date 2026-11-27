import type { Page } from '@open-slide/core';
import { content } from '../../data';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import WaveLane from '../components/WaveLane';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const perSlot = (wave: (typeof content.waves.anchors)[number]) =>
	`${Number.isInteger(wave.pointsPerSlot) ? wave.pointsPerSlot : `≈${Math.round(wave.pointsPerSlot)}`} pt / slot`;

// One worked example under the lane; the anchors carry the ladder.
const EXAMPLE = content.waves.anchors.find((wave) => wave.wave === 5)!;
const SHAPE = [[`w${EXAMPLE.wave}`, `${EXAMPLE.budget}`, `${EXAMPLE.slots}`, perSlot(EXAMPLE)]] as const;
const SPAN = `${content.waves.anchors[0].budget} → ${content.waves.anchors[content.waves.anchors.length - 1].budget} points`;
const X = content.waves.cooldownTicks;
// The module's tick quantum (htd-spacetime snapshot.rs; not part of data/game).
const TICK_MS = 50;
const SECONDS = (X * TICK_MS) / 1000;

const Waves: Page = () => (
	<div style={base}>
		<Head
			kicker="05 · the wave"
			title="a budget, a lane, a cooldown"
			lede={`The wave is a point budget and a slot count. Each slot has a cooldown of ${X} ticks (${SECONDS} s): whenever a squad is spawned, one slot goes on cooldown. The wave AI arranges the whole wave at the boundary; the anchors are the balance knobs.`}
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 05 — THE WAVE LANE">
					<div style={{ padding: '18px 24px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 16 }}>
						<WaveLane
							budget={EXAMPLE.budget}
							spent={2}
							cooldown={SECONDS}
							slots={[
								{ name: 'swarm line', profile: 'all-swarm · 6' },
								{ name: 'pincer', profile: 'split arc · 18' },
								{ name: 'open', profile: 'the plan holds it' },
								{ name: 'open', profile: '36 left' },
								{ name: 'open', profile: '36 left' },
							]}
						/>
						<div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: 16 }}>
							<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '13px 15px' }}>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
									<span style={labelStyle}>difficulty is two numbers</span>
									<Claim kind="proposed" />
								</div>
								<div style={{ display: 'grid', gridTemplateColumns: '50px 1fr 1fr 1.2fr', gap: 6, marginTop: 10 }}>
									<span />
									{['points', 'slots', 'average'].map((h) => (
										<span key={h} style={{ fontFamily: MONO, fontSize: 9, color: C.muted, letterSpacing: '0.1em' }}>{h}</span>
									))}
									{SHAPE.map((row) => (
										<div key={row[0]} style={{ display: 'contents' }}>
											<span style={{ fontFamily: MONO, fontSize: 11, color: C.muted }}>{row[0]}</span>
											<span style={{ fontFamily: MONO, fontSize: 16, color: 'var(--osd-accent)' }}>{row[1]}</span>
											<span style={{ fontFamily: MONO, fontSize: 16, color: C.ivory }}>{row[2]}</span>
											<span style={{ fontFamily: MONO, fontSize: 11, color: C.muted }}>{row[3]}</span>
										</div>
									))}
								</div>
								<div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 8 }}>
									a shape, not a pinned curve · the anchors carry {SPAN} · past w10 the ladder continues at +12 per wave
									<br />
									the plan buys within the budget · leftover budget is lost · P ≥ S × cheapest squad
								</div>
							</div>
							<div style={{ border: `1px solid ${C.ring}`, background: C.node, padding: '13px 15px' }}>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
									<span style={labelStyle}>when the wave ends</span>
									<Claim kind="proposed" />
								</div>
								<div style={{ ...monoStyle, fontSize: 11, color: C.ivory, marginTop: 8, lineHeight: 1.55 }}>
									every planned spawn fired · every member arrived · the field clears
									<br />
									the clear tick is the split · the stopwatch reads the run
									<br />
									tower zero · the field clears · the wave re-plans with a fresh nonce
									<br />
									wallet, placements and purchases stay · the clock keeps running
									<br />
									the wave number, budget and slot count stay
								</div>
								<div style={{ ...monoStyle, fontSize: 9.5, color: C.muted, marginTop: 7, borderTop: `1px solid ${C.ring}`, paddingTop: 5 }}>
									no fixed timer · a fired spawn is not a delivered squad · a program rewrite is free
								</div>
							</div>
						</div>
						<div style={{ flex: 1 }} />
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 11, display: 'flex', justifyContent: 'space-between', gap: 16 }}>
							<span style={{ ...monoStyle, fontSize: 11, color: C.muted }}>
								one spawn = one slot = one squad · each slot’s cooldown X is a balance knob (authored: {X} ticks = {SECONDS} s)
								<br />
								at most one spawn per tick · the wave’s one pair is a spawn delayed onto the next spawn’s tick — emergent by score, never declared
							</span>
							<span style={{ ...monoStyle, fontSize: 11, color: 'var(--osd-accent)' }}>
								budget and slots are public · the plan is hidden until each spawn fires
							</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/018 D1">
				<Claim kind="proposed" />
				The wave is arranged at the boundary over slot cooldowns. When the previous field clears, the
				AI reads the typed defense profile and plans the whole wave: squad, slot, tick and bearing per
				spawn. The plan lives in a private row per wave; a fired spawn becomes a public row.
			</Margin>
			<Margin kind="source" cite="harness-td/018 R13; harness-td/006 D1">
				<Claim kind="settled" />
				Readiness and stagger are different clocks: all slots are ready at the boundary; the
				⌊s·X/S⌋ first-readies are the plan’s scheduling stagger. A host pause advances the sim one
				tick, never the plan. The hidden chain keeps the tick.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Waves;
