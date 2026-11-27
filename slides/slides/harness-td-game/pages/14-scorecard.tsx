import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, MONO, base, labelStyle, monoStyle } from '../theme';

const SITUATIONS = ['swarm', 'shield wall', 'pincer', 'tank column', 'elite escort', 'fast', 'saturation', 'mixed'];
const PROGRAMS = ['beam', 'bullet', 'wave', 'grenade', 'mixed', 'boot'];
const MARKS = [
	['◐', '×', '●', '●', '×', '◐', '◐', '◐'],
	['×', '◐', '◐', '●', '◐', '●', '◐', '◐'],
	['●', '◐', '●', '×', '◐', '●', '◐', '●'],
	['◐', '●', '●', '◐', '●', '×', '◐', '◐'],
	['●', '●', '●', '◐', '◐', '●', '◐', '◐'],
	['×', '×', '×', '×', '×', '×', '×', '×'],
] as const;

const SCORE = [
	['ticks to clear', '2,730'],
	['leaks', '3'],
	['shots / hits', '131 / 88'],
	['credits earned / spent', '190 / 110'],
	['energy in force', '18 / 24'],
	['load count', '6'],
	['idle ticks', '41'],
] as const;

const glyph = (m: string) => (m === '●' ? '■' : m === '◐' ? '◐' : '×');
const tone = (m: string) => (m === '●' ? 'var(--osd-accent)' : m === '◐' ? C.muted : C.danger);

const Scorecard: Page = () => (
	<div style={base}>
		<Head
			kicker="14 · the comparison"
			title="six programs, eight situations"
			lede="A design matrix, not a live match. The cargo harness pins the prototype roster; these are the designed contrasts: every weapon has a squad it folds to, and mixed holds most while paying for both weapons in energy."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 14 — THE SCORECARD">
					<div style={{ padding: '16px 22px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
						<div style={{ display: 'flex', justifyContent: 'space-between' }}>
							<span style={labelStyle}>par · bounds, not exact zeros</span>
							<span style={{ ...monoStyle, fontSize: 11, color: C.muted }}>ScenarioRow · spawned / killed / leaked / shots / hits</span>
						</div>
						<div style={{ flex: 1, marginTop: 10 }}>
							<div style={{ display: 'grid', gridTemplateColumns: '92px repeat(8, 1fr)', gap: 4 }}>
								<span />
								{SITUATIONS.map((s) => (
									<span key={s} style={{ fontFamily: MONO, fontSize: 8.5, color: C.muted, textAlign: 'center', lineHeight: 1.3 }}>{s}</span>
								))}
								{PROGRAMS.map((p, row) => (
									<div key={p} style={{ display: 'contents' }}>
										<span style={{ fontFamily: MONO, fontSize: 11, color: C.ivory, alignSelf: 'center' }}>{p}</span>
										{MARKS[row].map((m, col) => (
											<span key={col} style={{ fontFamily: MONO, fontSize: 18, lineHeight: 2.4, color: tone(m), textAlign: 'center', background: C.surface, border: `1px solid ${C.ring}` }}>{glyph(m)}</span>
										))}
									</div>
								))}
							</div>
						</div>
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 8, display: 'flex', gap: 18, ...monoStyle, fontSize: 11, color: C.muted }}>
							<span>■ holds</span>
							<span>◐ partial</span>
							<span>× folds</span>
							<span style={{ marginLeft: 'auto' }}>boot leaks by design; the first load must beat it</span>
						</div>
						<div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 8, paddingTop: 8, display: 'flex', gap: 14 }}>
							<div style={{ flex: 1, minWidth: 0 }}>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
									<span style={{ ...labelStyle, fontSize: 9 }}>post-wave score · proposed</span>
									<Claim kind="proposed" />
								</div>
								<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '5px 10px', marginTop: 6 }}>
									{SCORE.map(([label, value]) => (
										<div key={label}>
											<div style={{ ...monoStyle, fontSize: 8, color: C.muted }}>{label}</div>
											<div style={{ ...monoStyle, fontSize: 12, color: C.ivory }}>{value}</div>
										</div>
									))}
								</div>
								<div style={{ ...monoStyle, fontSize: 8.5, color: C.muted, marginTop: 5 }}>
									the harness pins the prototype roster; these rows are the design target
								</div>
							</div>
							<div style={{ width: 300, borderLeft: `1px solid ${C.ring}`, paddingLeft: 12 }}>
								<div style={{ ...monoStyle, fontSize: 8, color: C.muted }}>the four families · their worst read</div>
								<div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 5 }}>
									{[
										['beam', 'shield wall'],
										['bullet', 'swarm line'],
										['wave', 'tank column'],
										['grenade', 'fast'],
									].map(([w, bad]) => (
										<div key={w} style={{ display: 'flex', justifyContent: 'space-between', ...monoStyle, fontSize: 10 }}>
											<span style={{ color: C.ivory }}>{w}</span>
											<span style={{ color: C.danger }}>{bad}</span>
										</div>
									))}
								</div>
								<div style={{ ...monoStyle, fontSize: 9, color: C.muted, marginTop: 6 }}>
									mixed holds most · both wired weapons draw energy even when idle
								</div>
							</div>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/018 D1; harness-td/014 D1">
				<Claim kind="proposed" />
				The designed contrasts: a beam folds to a shield wall, a bullet folds to a swarm line, a wave folds
				to a tank column, a grenade folds to a fast squad. Mixed holds. The cargo harness pins the
				prototype roster; the planned waves read the whole defense profile, so the scorecard rig keeps a
				candidate slice until the planner lands.
			</Margin>
			<Margin kind="source" cite="docs/architecture.md § The scorecard contract">
				<Claim kind="settled" />
				The scorecard is a cargo test harness, not a spectator score. The live client does not subscribe
				to shots or hits; impact effects remain a synthesis from rows and timing.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Scorecard;
