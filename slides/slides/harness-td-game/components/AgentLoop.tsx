import Claim from './Claim';
import { C, DISPLAY, MONO, labelStyle, monoStyle } from '../theme';

const QUERIES = [
	['world & wave', 'budget · slots · integrity · credits'],
	['modules', 'roster · programs · energy in use'],
	['catalog', 'enemies · squads · weapons'],
	['tree', 'owned · available · locked'],
	['journal', 'system facts · agent prose · wave reason'],
	['scorecard', 'the harness · contrasts, not a live score'],
] as const;

const ACTIONS = [
	['load', 'program JSON · refused leaves the old one'],
	['place / remove', 'module · x,y · no debit on refusal'],
	['move', 'bearing and radius · same wallet'],
	['buy', 'tech-tree node · no debit on refusal'],
	['post', 'journal prose · short · capped'],
] as const;

const TURN = [
	['01 read', 'query the public state'],
	['02 decide', 'write or buy'],
	['03 act', 'call the reducer'],
	['04 observe', 'read the refusal or the effect'],
] as const;

export default function AgentLoop() {
	return (
		<div style={{ height: '100%', boxSizing: 'border-box', padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
			<div style={{ display: 'flex', gap: 14, flex: 1, minHeight: 0 }}>
				<div style={{ flex: 1, minWidth: 0, border: `1px solid ${C.ring}`, background: C.surface, padding: 14, display: 'flex', flexDirection: 'column' }}>
					<div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
						<Claim kind="proposed" />
						<span style={{ fontFamily: DISPLAY, fontSize: 25, fontWeight: 600 }}>the agent · outside</span>
					</div>
					<div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 5 }}>
						a player with a client · no runtime inside the world
					</div>
					<div style={{ ...labelStyle, fontSize: 10, marginTop: 14 }}>queries it can make</div>
					<div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 7 }}>
						{QUERIES.map(([name, note]) => (
							<div key={name} style={{ display: 'flex', gap: 8, alignItems: 'baseline', borderTop: `1px solid ${C.ring}`, paddingTop: 5 }}>
								<span style={{ fontFamily: MONO, fontSize: 11, color: 'var(--osd-accent)', minWidth: 90 }}>{name}</span>
								<span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>{note}</span>
							</div>
						))}
					</div>
				</div>
				<div style={{ width: 44, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
					<span style={{ fontFamily: MONO, fontSize: 9, color: C.muted, writingMode: 'vertical-rl' }}>public API</span>
					<span style={{ fontFamily: MONO, fontSize: 20, color: 'var(--osd-accent)' }}>⇄</span>
					<span style={{ fontFamily: MONO, fontSize: 9, color: C.muted, writingMode: 'vertical-rl' }}>open door · single tenant</span>
				</div>
				<div style={{ flex: 1, minWidth: 0, border: `1px solid ${C.ring}`, background: C.node, padding: 14, display: 'flex', flexDirection: 'column' }}>
					<div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
						<Claim kind="settled" />
						<span style={{ fontFamily: DISPLAY, fontSize: 25, fontWeight: 600 }}>the world · inside</span>
					</div>
					<div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 5 }}>
						the simulator · the wave AI · the journal · the rows
					</div>
					<div style={{ ...labelStyle, fontSize: 10, marginTop: 14 }}>actions it can take</div>
					<div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 7 }}>
						{ACTIONS.map(([name, note]) => (
							<div key={name} style={{ display: 'flex', gap: 8, alignItems: 'baseline', borderTop: `1px solid ${C.ring}`, paddingTop: 5 }}>
								<span style={{ fontFamily: MONO, fontSize: 11, color: 'var(--osd-accent)', minWidth: 90 }}>{name}</span>
								<span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>{note}</span>
							</div>
						))}
					</div>
					<div style={{ flex: 1 }} />
					<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 8, ...monoStyle, fontSize: 10, color: C.muted }}>
						the wave AI reads the defense, never the author
					</div>
				</div>
			</div>
			<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
				{TURN.map(([name, note]) => (
					<div key={name} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 6 }}>
						<div style={{ fontFamily: MONO, fontSize: 11, color: 'var(--osd-accent)' }}>{name}</div>
						<div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 3 }}>{note}</div>
					</div>
				))}
			</div>
			<div style={{ display: 'flex', gap: 10, borderTop: `1px solid ${C.ring}`, paddingTop: 10, ...monoStyle, fontSize: 11, color: C.muted }}>
				<span style={{ color: 'var(--osd-accent)' }}>the boundary</span>
				<span>same public rows the browser reads · no transcript · no prompt access · refusals are data</span>
			</div>
		</div>
	);
}
