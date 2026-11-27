import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Pie from '../components/Pie';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const CUES = [
	['00', 'counter', 'glyph and formation read the squad before it engages — the legibility gate'],
	['01', 'spawn', 'a squad enters on the rim · bearing and formation'],
	['02', 'beam', 'hitscan line · impact mark · shield front resists'],
	['03', 'bullet', 'tracer · single impact · the cheap answer'],
	['04', 'wave', 'expanding arc · multi-hit · the swarm answer'],
	['05', 'splash', 'grenade arc · cluster burst · authored hitbox'],
	['06', 'hold', 'a module cycles · a leak lands on the crust ring'],
] as const;

const COVERAGE = [
	['movement', 'samples, holds, slew, resume'],
	['weapons', 'beam · bullet · wave · grenade'],
	['enemies', 'triangle · fork · hexagon · ring'],
	['feedback', 'light · particles · marks · flashes'],
] as const;

const ArenaShowcase: Page = () => (
	<div style={base}>
		<Head
			kicker="08 · dev showcase · arena"
			title="the arena showcase"
			lede="A scripted battle that touches every VFX, movement and authored hitbox. No server, no world: it mounts the shared arena lib. The second job is to force that lib."
		/>
		<Spread
			frame={
				<Frame tag="SHOWCASE 01 — ARENA · DEV ONLY">
					<div style={{ height: '100%', boxSizing: 'border-box', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
						<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '6px 12px', display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 10, color: C.muted }}>
							<span>storyboard · scripted</span>
							<span>no server · no world</span>
							<span style={{ color: 'var(--osd-accent)' }}>Canvas 2D · 60 fps · interpolated 20 Hz</span>
						</div>
						<div style={{ display: 'flex', gap: 10, flex: 1, minHeight: 0 }}>
							<div style={{ flex: 1, minWidth: 0, border: `1px solid ${C.ring}`, background: C.ground }}>
								<Pie
									integrity={78}
									modules={[{ state: 'live' }, { state: 'live', angle: -30 }, { state: 'staged', angle: 30 }, { state: 'empty', angle: 90 }]}
									approach={{ bearing: 158, gap: 0.9 }}
									enemies={[
										{ kind: 'triangle', angle: 202, radius: 215 },
										{ kind: 'fork', angle: 318, radius: 200 },
										{ kind: 'hexagon', angle: 84, radius: 235 },
										{ kind: 'ring', angle: 145, radius: 185, hp: 0.8 },
									]}
								/>
							</div>
							<div style={{ width: 290, display: 'flex', flexDirection: 'column', gap: 8 }}>
								<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: 9 }}>
									<div style={{ ...labelStyle, fontSize: 9 }}><Claim kind="proposed" />the cue sheet</div>
									{CUES.map(([n, name, note]) => (
										<div key={n} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 3, marginTop: 3 }}>
											<div style={{ display: 'flex', gap: 7, alignItems: 'baseline' }}>
												<span style={{ fontFamily: MONO, fontSize: 8.5, color: 'var(--osd-accent)' }}>{n}</span>
												<span style={{ fontFamily: DISPLAY, fontSize: 16, fontWeight: 600 }}>{name}</span>
											</div>
											<div style={{ ...monoStyle, fontSize: 9, color: C.muted, marginTop: 1 }}>{note}</div>
										</div>
									))}
								</div>
								<div style={{ border: `1px solid ${C.ring}`, background: C.node, padding: 9, flex: 1 }}>
									<div style={{ ...labelStyle, fontSize: 9 }}>what it exercises</div>
									{COVERAGE.map(([name, note]) => (
										<div key={name} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 3, marginTop: 3 }}>
											<div style={{ fontFamily: MONO, fontSize: 9.5, color: C.ivory }}>{name}</div>
											<div style={{ ...monoStyle, fontSize: 8.5, color: C.muted, marginTop: 1 }}>{note}</div>
										</div>
									))}
									<div style={{ ...monoStyle, fontSize: 8.5, color: C.muted, marginTop: 5, borderTop: `1px solid ${C.ring}`, paddingTop: 4 }}>
										live: Canvas 2D, solid strokes, min 1.5 px at the board strip · shipped motion tokens: slew 16 ms · loss flash 900 ms · refusal fade 160 ms · reduced-motion keeps marks
									</div>
								</div>
							</div>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="screen" cite="harness-td/014 D6; AGENTS.md § Webapp">
				<Claim kind="proposed" />
				The arena showcase is a development bench, not a product route. It mounts the real arena and
				FX; a scripted world drives the cues. No SpacetimeDB, no game database, no controls.
			</Margin>
			<Margin kind="rule" cite="harness-td/014 D6">
				<Claim kind="proposed" />
				The showcase exists to force the arena lib out of the shell. If the product and the showcase
				both mount it, the lib is real.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default ArenaShowcase;
