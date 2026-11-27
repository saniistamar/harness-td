import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle, proseStyle } from '../theme';

const SOURCES = [
	{ tag: 'SYSTEM', title: 'the module', note: 'load accepted · refused · leak · purchase · death · restart' },
	{ tag: 'AGENT', title: 'post_journal', note: 'short prose · attributable · capped' },
	{ tag: 'AI', title: 'wave reason', note: 'the squad and why it was bought' },
] as const;

type Entry = { tick: string; kind: 'SYSTEM' | 'AGENT' | 'AI'; text: string; note?: string; danger?: boolean };

const ROWS: Entry[] = [
	{ tick: 's00', kind: 'SYSTEM', text: 'wave 5 · 48 points · 4 slots · every 5 s' },
	{ tick: 's00', kind: 'AI', text: 'swarm line · 6 pt · exploited: single-target' },
	{ tick: 's01', kind: 'SYSTEM', text: 'load refused · sentry · E_ENERGY · 26e / 24e · guard still live', danger: true },
	{ tick: 's01', kind: 'AGENT', text: 'I cut the second beam; the shield wall needs a grenade branch.' },
	{ tick: 's02', kind: 'SYSTEM', text: 'load accepted · sentry · by player · frame restarts · weapon input wired' },
	{ tick: 's02', kind: 'AI', text: 'shield wall · 22 pt · exploited: beam-heavy' },
	{ tick: 's03', kind: 'SYSTEM', text: 'leak · chaser · −5 integrity · 77 left', danger: true },
	{ tick: 's03', kind: 'AGENT', text: 'The front arc eats the beam. Switching to grenade next slot.' },
	{ tick: 's03', kind: 'SYSTEM', text: 'purchase · energy III · −420c · cap 24 → 30' },
	{ tick: 's03', kind: 'SYSTEM', text: 'tower death · wave-boundary snapshot restored · budget re-offered', danger: true },
];

function Row({ entry }: { entry: Entry }) {
	const system = entry.kind === 'SYSTEM';
	const ai = entry.kind === 'AI';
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
			<span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.08em', color: ai ? 'var(--osd-accent)' : system ? C.ivory : C.muted }}>{entry.kind}</span>
			<span style={{ ...(system || ai ? monoStyle : proseStyle), fontSize: system ? 12 : ai ? 11 : 14, color: entry.danger ? C.danger : C.ivory }}>{entry.text}</span>
		</div>
	);
}

const Journal: Page = () => (
	<div style={base}>
		<Head
			kicker="13 · the journal"
			title="three voices, one lane"
			lede="The module records what happened. The wave AI says why it bought a squad. The agent posts what it meant to do. The lane orders all three."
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
							<span style={labelStyle}>one wave · slot-ordered</span>
							<span style={{ ...monoStyle, fontSize: 9, color: C.muted }}>a load applies at the next tick · the next slot's read changes · a death returns to slot 0 and restores the wave-boundary snapshot</span>
						</div>
						<div style={{ borderTop: `1px solid ${C.ring}`, flex: 1, minHeight: 0 }}>
							{ROWS.map((row, i) => (
								<Row key={`${row.tick}-${i}`} entry={row} />
							))}
						</div>
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 7, display: 'flex', justifyContent: 'space-between', gap: 16 }}>
							<span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>
								facts are system rows · intent is agent prose · reasons are AI rows · no transcript
							</span>
							<span style={{ ...monoStyle, fontSize: 10, color: 'var(--osd-accent)' }}>
								the next squad stays hidden · the reason arrives after the spawn
							</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/012 D2; harness-td/014 D1">
				<Claim kind="proposed" />
				The journal is the memory of the loop. The AI reason row is new; it gives the agent and the
				spectator the same lesson without revealing the next choice.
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
