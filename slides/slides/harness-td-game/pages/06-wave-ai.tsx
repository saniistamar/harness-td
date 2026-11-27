import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { EnemyGlyph } from '../components/EnemyCard';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const READ = [
	['modules', '3 / 4'],
	['weapons', 'beam ×2 · bullet ×1'],
	['energy', '18 / 24'],
	['recent', '0 leaks · 14 kills'],
] as const;

const SQUADS = ['swarm line', 'shield wall', 'pincer', 'elite escort'] as const;
const FEATURES = ['single-target', 'beam-heavy', 'static arc', 'no burst'] as const;
const MARKS = [
	['●', '×', '◐', '◐'],
	['◐', '●', '◐', '×'],
	['◐', '◐', '●', '◐'],
	['×', '◐', '◐', '●'],
] as const;

const WaveAI: Page = () => (
	<div style={base}>
		<Head
			kicker="06 · the wave AI"
			title="it reads the defense, not the author"
			lede="At the boundary the planner reads the typed defense profile and picks a multiset of squads within the budget; the hidden chain breaks the tie. The plan is hidden until each spawn fires — and no reason is ever printed."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 06 — THE WAVE AI">
					<div style={{ padding: '18px 22px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 13 }}>
						<div style={{ display: 'grid', gridTemplateColumns: '1fr 1.25fr 1fr', gap: 12, flex: 1, minHeight: 0 }}>
							<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '12px 14px' }}>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
									<span style={{ ...labelStyle, fontSize: 10 }}>01 · read</span>
									<Claim kind="proposed" />
								</div>
								<div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 10 }}>
									{READ.map(([k, v]) => (
										<div key={k} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 5 }}>
											<div style={{ fontFamily: MONO, fontSize: 9, color: C.muted }}>{k}</div>
											<div style={{ fontFamily: MONO, fontSize: 13, color: C.ivory, marginTop: 2 }}>{v}</div>
										</div>
									))}
								</div>
								<div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 9 }}>
									typed DefenseProfile · no journal or program handle
									<br />
									wired weapon families · an idle weapon node can bait the AI
								</div>
							</div>
							<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '12px 14px', minWidth: 0 }}>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
									<span style={{ ...labelStyle, fontSize: 10 }}>02 · score the affordable squads</span>
									<Claim kind="proposed" />
								</div>
								<div style={{ display: 'grid', gridTemplateColumns: '92px repeat(4, 1fr)', gap: 5, marginTop: 10 }}>
									<span />
									{FEATURES.map((f) => (
										<span key={f} style={{ fontFamily: MONO, fontSize: 8, color: C.muted, textAlign: 'center', lineHeight: 1.3 }}>{f}</span>
									))}
									{SQUADS.map((s, row) => (
										<div key={s} style={{ display: 'contents' }}>
											<span style={{ fontFamily: MONO, fontSize: 10, color: C.ivory, alignSelf: 'center' }}>{s}</span>
											{MARKS[row].map((m, col) => (
												<span
													key={col}
													style={{
														fontFamily: MONO,
														fontSize: 21,
														lineHeight: 1.6,
														textAlign: 'center',
														color: m === '●' ? 'var(--osd-accent)' : m === '◐' ? C.muted : C.danger,
														background: C.node,
														border: `1px solid ${C.ring}`,
													}}
												>
													{m}
												</span>
											))}
										</div>
									))}
								</div>
								<div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 8 }}>
									● fit · ◐ partial · × poor · the top band goes to the tie-break
								</div>
							</div>
							<div style={{ border: `1px solid var(--osd-accent)`, background: C.node, padding: '12px 14px' }}>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
									<span style={{ ...labelStyle, fontSize: 10 }}>03 · fire the plan</span>
									<Claim kind="proposed" />
								</div>
								<div style={{ fontFamily: DISPLAY, fontSize: 25, fontWeight: 600, marginTop: 9 }}>shield wall</div>
								<div style={{ fontFamily: MONO, fontSize: 10, color: 'var(--osd-accent)', marginTop: 3 }}>22 pt · shield-front · slot 3</div>
								<svg viewBox="0 0 240 110" style={{ width: '100%', height: 100, display: 'block', marginTop: 6 }} aria-hidden>
									<path d="M20 14 Q120 -2 220 14" fill="none" stroke={C.ring} strokeWidth={1} strokeDasharray="4 5" />
									<g transform="translate(120 44)"><EnemyGlyph shape="ring" scale={0.52} /></g>
									<g transform="translate(82 82)"><EnemyGlyph shape="hexagon" scale={0.48} /></g>
									<g transform="translate(158 82)"><EnemyGlyph shape="hexagon" scale={0.48} /></g>
								</svg>
								<div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 7, lineHeight: 1.55 }}>
									the counter read: glyph and formation say the squad at game speed
									<br />
									no reason row · no printed why · the composition rides the wave-clear row
								</div>
								<div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 9, paddingTop: 7, ...monoStyle, fontSize: 9, color: C.muted }}>
									the plan is hidden until each spawn fires
								</div>
							</div>
						</div>
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 10, display: 'flex', justifyContent: 'space-between', gap: 16 }}>
							<span style={{ ...monoStyle, fontSize: 11, color: C.muted }}>
								<Claim kind="proposed" />the planner receives a typed defense profile · no prose, prompts or journal handle
							</span>
							<span style={{ ...monoStyle, fontSize: 11, color: 'var(--osd-accent)' }}>
								a mid-wave load shapes the next attempt’s or wave’s plan, never the plan in flight
							</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/019 D1; harness-td/019 D6">
				<Claim kind="proposed" />
				The planner is old-fashioned: a scoring table over authored squads, not a model. It reacts to
				the defense, so a balanced program can force a bad plan. Squad profiles are public; the
				weights are not. The reason row retires: each squad must read as a counter at game speed
				through glyph and formation. The matrix on this page is the designer’s sketch.
			</Margin>
			<Margin kind="source" cite="harness-td/006 D1; harness-td/019 R56">
				<Claim kind="proposed" />
				The hidden chain breaks the top-band tie and sets the bearings, seeded by a per-attempt nonce.
				The plan’s boundary is private, so no honest pressure read exists — the slot marks own the
				timing; the rim never explains.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default WaveAI;
