import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle, proseStyle } from '../theme';

// A sketch spread, not a live read: the split values are authored.
const SPLITS: Array<[string, string, string]> = [
	['w1', '00:41', '0'],
	['w2', '01:33', '0'],
	['w3', '02:47', '1'],
	['w4', '03:58', '1'],
	['w5', '05:36', '2'],
];

const FACTS: Array<[string, string]> = [
	['endless', 'no finish line · past w10 the budget continues at +12 per wave and the slot count tracks it · past S = X the wave lengthens instead of firing two spawns per tick'],
	['the stopwatch', 'elapsed = tick − run_start_tick · the tick advances only on simulated ticks, so pauses are excluded by construction · the only time read'],
	['the split table', 'one row per cleared wave, keyed on the run ordinal · the clear tick is the split · the restart count is the run total; a wave’s own deaths difference against the previous split'],
	['the concede', 'a death is a legal concede that costs time: nothing rolls back, the wave re-plans, the clock keeps running · reset_world starts a new run and re-owns the starting kit'],
	['vertical scaling', 'the recorded future lever: stronger enemies — the same strength compressed into fewer bodies — once crowding and length stop being enough'],
];

const Run: Page = () => (
	<div style={base}>
		<Head
			kicker="16 · the run"
			title="the run is endless, the clock is the score"
			lede="No finish line and no personal best: the competitive read is time spent on the whole run. The stopwatch is the only time read; the split table is the record; a death is a concede that costs time."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 16 — THE RUN">
					<div style={{ padding: '16px 24px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 12 }}>
						<div style={{ display: 'flex', gap: 12, alignItems: 'stretch' }}>
							<div style={{ border: `1px solid var(--osd-accent)`, background: C.node, padding: '10px 18px', minWidth: 230 }}>
								<div style={{ ...labelStyle, fontSize: 10 }}>stopwatch · run 1</div>
								<div style={{ fontFamily: DISPLAY, fontSize: 46, fontWeight: 700, color: 'var(--osd-accent)', lineHeight: 1.1 }}>05:36</div>
								<div style={{ ...monoStyle, fontSize: 9.5, color: C.muted, marginTop: 4 }}>pauses excluded by construction</div>
							</div>
							<div style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.surface, padding: '10px 14px', minWidth: 0 }}>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
									<span style={labelStyle}>the split table · sketch</span>
									<Claim kind="proposed" />
									<span style={{ ...monoStyle, fontSize: 9.5, color: C.muted, marginLeft: 'auto' }}>wave · split · restarts (run total)</span>
								</div>
								<div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6, marginTop: 8 }}>
									{SPLITS.map(([wave, split, restarts]) => (
										<div key={wave} style={{ border: `1px solid ${C.ring}`, background: C.node, padding: '7px 9px', textAlign: 'center' }}>
											<div style={{ fontFamily: MONO, fontSize: 9, color: C.muted }}>{wave}</div>
											<div style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: 700, color: C.ivory }}>{split}</div>
											<div style={{ fontFamily: MONO, fontSize: 9, color: restarts === '0' ? C.muted : C.danger }}>↩ {restarts}</div>
										</div>
									))}
								</div>
							</div>
						</div>
						<div style={{ flex: 1, minHeight: 0 }}>
							{FACTS.map(([name, body], i) => (
								<div key={name} style={{ display: 'grid', gridTemplateColumns: '150px 34px 1fr', gap: 10, alignItems: 'baseline', padding: '9px 0', borderTop: i === 0 ? `1px solid ${C.ring}` : undefined }}>
									<span style={{ fontFamily: DISPLAY, fontSize: 21, fontWeight: 600 }}>{name}</span>
									<Claim kind="proposed" />
									<span style={{ ...proseStyle, fontSize: 14.5, color: C.muted }}>{body}</span>
								</div>
							))}
						</div>
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 10, display: 'flex', justifyContent: 'space-between', gap: 16 }}>
							<span style={{ ...monoStyle, fontSize: 11, color: C.muted }}>
								<Claim kind="proposed" />no personal best, no leaderboard service in this scope · the split rows are history, not a score wall
							</span>
							<span style={{ ...monoStyle, fontSize: 11, color: 'var(--osd-accent)' }}>
								the anchors are balance knobs, set last
							</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/018 D4; harness-td/018 D5">
				<Claim kind="proposed" />
				The run is endless: crowding and length are the accepted pressures, and vertical scaling is the
				noted lever past them. The run row carries the run ordinal, run_start_tick and the restart
				count; a split row per wave carries the wave and its clear tick. reset_world increments the
				ordinal and zeroes the stopwatch; the old runs stay as history.
			</Margin>
			<Margin kind="source" cite="harness-td/018 R48; harness-td/018 R5">
				<Claim kind="settled" />
				The split’s restart count is the run total — clients difference. No persistence beyond the
				run: no personal best keeping at all in this scope, and printing waits for human review.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Run;
