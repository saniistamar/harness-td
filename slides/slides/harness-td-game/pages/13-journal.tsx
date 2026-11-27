import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle, proseStyle } from '../theme';

const SOURCES = [
	{ tag: 'SYSTEM', title: 'the module', note: 'load · place · move · remove · purchase · leak · death · restart · wave clear with the split' },
	{ tag: 'AGENT', title: 'post_journal', note: 'short prose · attributable · capped' },
] as const;

type Entry = { tick: string; kind: 'SYSTEM' | 'AGENT'; text: string; note?: string; danger?: boolean };

const ROWS: Entry[] = [
	{ tick: 's01', kind: 'SYSTEM', text: 'load refused · sentry · E_ENERGY · 26e / 24e · guard still live', danger: true },
	{ tick: 's01', kind: 'AGENT', text: 'I cut the second beam; the shield wall needs a grenade branch.' },
	{ tick: 's02', kind: 'SYSTEM', text: 'load accepted · sentry · by player · frame restarts · weapon input wired' },
	{ tick: 's03', kind: 'SYSTEM', text: 'leak · chaser ×3 · −15 integrity · 67 left', danger: true },
	{ tick: 's03', kind: 'AGENT', text: 'The front arc eats the beam. Switching to grenade next load.' },
	{ tick: 's03', kind: 'SYSTEM', text: 'purchase · energy III · −105c · cap 24 → 30' },
	{ tick: 's04', kind: 'SYSTEM', text: 'wave clear · split 03:12 · 2 shield wall + 1 swarm line' },
	{ tick: 's05', kind: 'SYSTEM', text: 'tower death · nothing rolls back · the wave re-plans · the clock keeps running', danger: true },
];

function Row({ entry }: { entry: Entry }) {
	const system = entry.kind === 'SYSTEM';
	return (
		<div
			style={{
				display: 'grid',
				gridTemplateColumns: '54px 70px 1fr',
				gap: 10,
				alignItems: 'baseline',
				padding: '6px 0',
				borderTop: `1px solid ${C.ring}`,
			}}
		>
			<span style={{ fontFamily: MONO, fontSize: 10, color: entry.danger ? C.danger : C.muted }}>{entry.tick}</span>
			<span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.08em', color: system ? C.ivory : C.muted }}>{entry.kind}</span>
			<span style={{ ...(system ? monoStyle : proseStyle), fontSize: system ? 12 : 14, color: entry.danger ? C.danger : C.ivory }}>{entry.text}</span>
		</div>
	);
}

const Journal: Page = () => (
	<div style={base}>
		<Head
			kicker="13 · the journal"
			title="two voices, one lane"
			lede="System rows carry what the module measured; agent prose says what it meant. No AI voice and no spawn row: the plan stays hidden, and the wave-clear row carries the split and the composition. The lane orders both."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 13 — THE JOURNAL">
					<div style={{ padding: '12px 22px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 8 }}>
						<div style={{ display: 'flex', gap: 10 }}>
							{SOURCES.map((source) => (
								<div key={source.tag} style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.surface, padding: '8px 11px', minWidth: 0 }}>
									<div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
										<span style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.1em', color: 'var(--osd-accent)' }}>{source.tag}</span>
										<Claim kind="proposed" />
									</div>
									<div style={{ fontFamily: DISPLAY, fontSize: 19, fontWeight: 600, marginTop: 2 }}>{source.title}</div>
									<div style={{ ...monoStyle, fontSize: 9, color: C.muted, marginTop: 2 }}>{source.note}</div>
								</div>
							))}
						</div>
						<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
							<span style={labelStyle}>one run · tick-stamped · rows aggregate per event kind per tick</span>
							<span style={{ ...monoStyle, fontSize: 9, color: C.muted }}>a load applies at the next tick · it shapes the next plan, never the plan in flight · a death re-plans the wave</span>
						</div>
						<div style={{ borderTop: `1px solid ${C.ring}`, flex: 1, minHeight: 0 }}>
							{ROWS.map((row, i) => (
								<Row key={`${row.tick}-${i}`} entry={row} />
							))}
						</div>
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 7, display: 'flex', justifyContent: 'space-between', gap: 16 }}>
							<span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>
								facts are system rows · intent is agent prose · no AI voice, no spawn row, no transcript
							</span>
							<span style={{ ...monoStyle, fontSize: 10, color: 'var(--osd-accent)' }}>
								the plan is hidden until each spawn fires · the clear row carries the split
							</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/018 D6; harness-td/018 R51">
				<Claim kind="proposed" />
				The journal is the memory of the loop, in two voices. System rows aggregate per event kind per
				tick — a leak row carries the count and the damage — and cap at 256 rows per world. The
				wave-clear row carries the split and the wave’s composition (the squad multiset), never a
				per-spawn history; empty prose refuses.
			</Margin>
			<Margin kind="source" cite="AGENTS.md § What this is; docs/architecture.md § The module">
				<Claim kind="settled" />
				The module owns world writes and publishes public rows. The prose note arrives through a
				reducer, never through a transcript read.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Journal;
