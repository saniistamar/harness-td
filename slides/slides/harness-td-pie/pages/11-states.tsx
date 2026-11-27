import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import { ModuleMark } from '../components/Board';
import Spread from '../components/Spread';
import type { ModuleState } from '../components/Pie';
import { C, MONO, base, labelStyle, monoStyle } from '../theme';

const MODULE_STATES: Array<[string, string, ModuleState]> = [
	['guard', 'LIVE', 'live'],
	['sentry', 'LIVE', 'live'],
	['spinner', 'STAGED', 'staged'],
	['—', 'EMPTY', 'empty'],
];

const JOURNAL_STATES = [
	['load refused', 'E_* code and measured edge on the row', true],
	['load accepted', 'energy in force · weapon wiring named', false],
	['purchase', 'node · cost · cap change', false],
	['wave clear', 'the split and the squad multiset on the row', false],
	['tower death', 'nothing rolls back · the wave re-plans · the clock keeps running', true],
] as const;

const CONNECTIONS = [
	['—', 'no world yet'],
	['paused', 'waiting for a watcher · the plan and the stopwatch hold'],
	['stale', 'retrying · veil'],
	['cannot-reach', 'reload'],
	['degraded', 'oracle fallback'],
	['dead', 'a process died'],
] as const;

const PLAN_STATES = [
	['the plan', 'hidden until each spawn fires · a fired spawn becomes a public row'],
	['fired spawns', 'public · the counter read is glyph and formation, never prose'],
	['the chain', 'hidden · nonce-seeded ties and bearings · never public'],
] as const;

const States: Page = () => (
	<div style={base}>
		<Head
			kicker="10 · inspection states"
			title="every state has a word"
			lede="The roster, the journal and the board name what is live, what is staged, what failed. The planner has two hidden states — the plan and the tie-break chain; what fires is public."
		/>
		<Spread
			frame={
				<Frame tag="SCREEN 05 — INSPECTION AND STATUS">
					<div style={{ padding: '20px 26px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 14 }}>
						<div style={{ display: 'flex', gap: 14 }}>
							<div style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.surface, padding: 14 }}>
								<div style={labelStyle}>module roster</div>
								{MODULE_STATES.map(([name, state, mark]) => (
									<div key={name} style={{ display: 'flex', alignItems: 'center', gap: 9, fontFamily: MONO, fontSize: 12, color: C.muted, marginTop: 7 }}>
										<ModuleMark state={mark} size={10} />
										<span style={{ flex: 1 }}>{name}</span>
										<span>{state}</span>
									</div>
								))}
								<div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 10, borderTop: `1px solid ${C.ring}`, paddingTop: 7 }}>
									shape carries state · no roster row changes hue
								</div>
							</div>
							<div style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.surface, padding: 14 }}>
								<div style={{ ...labelStyle, display: 'flex', alignItems: 'baseline', gap: 6 }}>
									<Claim kind="proposed" />journal states
								</div>
								{JOURNAL_STATES.map(([name, note, danger]) => (
									<div key={name} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontFamily: MONO, fontSize: 11, color: C.muted, marginTop: 7 }}>
										<span style={{ color: danger ? C.danger : 'var(--osd-accent)' }}>{name}</span>
										<span style={{ textAlign: 'right' }}>{note}</span>
									</div>
								))}
								<div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 10 }}>
									<Claim kind="proposed" />no reason row · no spawn row · rows aggregate per event kind per tick
								</div>
							</div>
							<div style={{ flex: 1, border: `1px solid var(--osd-accent)`, background: C.node, padding: 14 }}>
								<div style={{ ...labelStyle, display: 'flex', alignItems: 'baseline', gap: 6 }}>
									<Claim kind="proposed" />planner states · two hidden
								</div>
								{PLAN_STATES.map(([name, note]) => (
									<div key={name} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 6, marginTop: 6 }}>
										<div style={{ fontFamily: MONO, fontSize: 11, color: 'var(--osd-accent)' }}>{name}</div>
										<div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 2 }}>{note}</div>
									</div>
								))}
								<div style={{ ...monoStyle, fontSize: 9, color: C.muted, marginTop: 8 }}>
									the planner reads the defense, not the author
								</div>
							</div>
						</div>
						<div style={labelStyle}>connection and fallback</div>
						<div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 9 }}>
							{CONNECTIONS.map(([name, note]) => (
								<div key={name} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
									<div style={{ fontFamily: MONO, fontSize: 14, color: 'var(--osd-accent)' }}>{name}</div>
									<div style={{ ...monoStyle, fontSize: 10.5, color: C.muted, marginTop: 4 }}>{note}</div>
								</div>
							))}
						</div>
						<div style={{ flex: 1 }} />
						<div style={{ ...monoStyle, fontSize: 11, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
							<Claim kind="proposed" />the run advances only while watched · paused holds the plan and the stopwatch · a live module with no shot in N slots reads quiet
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="screen" cite="htd-web/DESIGN.md § Components; harness-td-pie · this spread">
				<Claim kind="proposed" />
				Roster, journal and planner states are read-only plates; no button writes to the world.
			</Margin>
			<Margin kind="rule" cite="harness-td/018 D1; harness-td/018 D5">
				<Claim kind="settled" />
				Stale retries on its own; cannot-reach needs a reload. Degradation is world state and clears
				only on a jev answer. The plan stays hidden until each spawn fires; the chain never surfaces.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default States;
