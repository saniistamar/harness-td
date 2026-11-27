import type { Page } from '@open-slide/core';
import content from '../../../content/content.json';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import WaveLane from '../components/WaveLane';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const perSlot = (wave: (typeof content.waves)[number]) =>
	`${Number.isInteger(wave.pointsPerSlot) ? wave.pointsPerSlot : `≈${Math.round(wave.pointsPerSlot)}`} pt / slot`;

// One worked example under the lane; the database deck tabulates all five.
const EXAMPLE = content.waves.find((wave) => wave.wave === 5)!;
const SHAPE = [[`w${EXAMPLE.wave}`, `${EXAMPLE.budget}`, `${EXAMPLE.slots}`, perSlot(EXAMPLE)]] as const;
const SPAN = `${content.waves[0].budget} → ${content.waves[content.waves.length - 1].budget} points`;

const Waves: Page = () => (
	<div style={base}>
		<Head
			kicker="05 · the wave"
			title="a budget, a lane, a cadence"
			lede="The wave is a point budget and a slot count. One slot fires every X seconds. The AI spends the budget one squad at a time; the numbers come from the harness-td-content database."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 05 — THE WAVE LANE">
					<div style={{ padding: '18px 24px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 16 }}>
						<WaveLane
							budget={48}
							spent={2}
							cadence={5}
							slots={[
								{ name: 'swarm line', profile: 'all-swarm · 6' },
								{ name: 'shield wall', profile: 'shield-front · 22' },
								{ name: 'open', profile: 'next' },
								{ name: 'open', profile: '20 left' },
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
									a shape, not a pinned curve · the database carries all five waves · {SPAN} · deck: harness-td-content
								</div>
							</div>
							<div style={{ border: `1px solid ${C.ring}`, background: C.node, padding: '13px 15px' }}>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
									<span style={labelStyle}>when the wave ends</span>
									<Claim kind="proposed" />
								</div>
								<div style={{ ...monoStyle, fontSize: 11, color: C.ivory, marginTop: 8, lineHeight: 1.55 }}>
									all slots spent · field clear · next wave
									<br />
									a slot with no affordable squad is spent empty · leftover budget is lost
									<br />
									tower zero · field clears · wave restarts at slot 0
									<br />
									full budget and slots re-offered · a fresh chain nonce varies bearings and ties
									<br />
									the wave number, budget and slot count stay
								</div>
								<div style={{ ...monoStyle, fontSize: 9.5, color: C.muted, marginTop: 7, borderTop: `1px solid ${C.ring}`, paddingTop: 5 }}>
									no fixed 1200-tick timer · the lane is the clock · a program rewrite is free
								</div>
							</div>
						</div>
						<div style={{ flex: 1 }} />
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 11, display: 'flex', justifyContent: 'space-between', gap: 16 }}>
							<span style={{ ...monoStyle, fontSize: 11, color: C.muted }}>
								one slot = one squad · the cooldown X is a balance constant (sketch: 5 s)
							</span>
							<span style={{ ...monoStyle, fontSize: 11, color: 'var(--osd-accent)' }}>
								budget and slots are public · the next squad is not
							</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/014 D1">
				<Claim kind="proposed" />
				The fixed curve, the boundary events and the elite flag retire. Difficulty is the point budget
				and the slot count; variety is the squad catalog.
			</Margin>
			<Margin kind="source" cite="world.rs:21-77; harness-td/006 D1">
				<Claim kind="settled" />
				The hidden chain and the 20 Hz tick stay. Pause still freezes the world; a resumed wave keeps
				its lane and budget rather than replaying a timer.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Waves;
