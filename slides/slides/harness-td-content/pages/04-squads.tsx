import type { Page } from '@open-slide/core';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Glyph, { type GlyphName } from '../components/Glyph';
import Head from '../components/Head';
import { content } from '../../data';
import { C, DISPLAY, MONO, base, monoStyle } from '../theme';

// cost minus the members' point total: the formation premium the schema
// documents ("cost is the member point total plus a formation premium").
const premium = (squad: (typeof content.squads)[number]): number => {
	const points = squad.members.reduce((sum, m) => {
		const enemy = content.enemies.find((e) => e.id === m.enemy);
		return sum + (enemy?.points ?? 0);
	}, 0);
	return squad.cost - points;
};

const Squads: Page = () => (
	<div style={base}>
		<Head
			kicker="04 · squads"
			title="eight premade formations"
			lede="The wave AI buys whole squads, never lone bodies. Each card is the authored formation on its walk-in field: mark per member, delay in seconds, cost as member points plus the formation premium."
		/>
		<div style={{ marginTop: 24, flex: 1, minHeight: 0 }}>
			<Frame tag="ARTIFACT 04 — THE SQUAD CATALOGUE">
				<div style={{ padding: '16px 20px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
					<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gridTemplateRows: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 12, flex: 1, minHeight: 0 }}>
						{content.squads.map((s) => (
							<div
								key={s.id}
								style={{
									border: `1px solid ${C.ring}`,
									borderRadius: 'var(--osd-radius)',
									background: C.surface,
									padding: '10px 12px',
									display: 'flex',
									flexDirection: 'column',
									minWidth: 0,
									gap: 4,
								}}
							>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
									<span style={{ fontFamily: DISPLAY, fontSize: 19, fontWeight: 600 }}>{s.name}</span>
									<span style={{ fontFamily: MONO, fontSize: 11, color: 'var(--osd-accent)', marginLeft: 'auto' }}>
										{s.cost} pt{s.members.length > 1 ? ` · ${s.members.length} bodies` : ''}
									</span>
								</div>
								<svg viewBox="0 0 300 170" style={{ width: '100%', flex: 1, minHeight: 0, display: 'block' }} aria-hidden>
									<path d="M20 18 Q150 -4 280 18" fill="none" stroke={C.ring} strokeWidth={1} strokeDasharray="4 6" />
									<text x={150} y={12} textAnchor="middle" fill={C.muted} fontFamily={MONO} fontSize={8} letterSpacing={1.4}>
										SPAWN RIM
									</text>
									<path d="M150 30 L150 74" stroke={C.ring} strokeWidth={1} strokeDasharray="3 5" />
									{(() => {
										const byId = new Map(content.enemies.map((e) => [e.id, e]));
										const maxDelay = Math.max(...s.members.map((m) => m.delay));
										return s.members.map((m, i) => (
											<g key={i} transform={`translate(${m.x} ${m.y + 8})`}>
												<Glyph name={(byId.get(m.enemy)?.glyph ?? 'triangle') as GlyphName} scale={0.42} width={3.5} />
												{m.delay > 0 ? (
													<text x={0} y={26} textAnchor="middle" fill={C.muted} fontFamily={MONO} fontSize={8.5}>
														+{m.delay}s
													</text>
												) : null}
												{maxDelay > 0 && i === 0 ? (
													<text x={-24} y={-30} fill={C.amberDim} fontFamily={MONO} fontSize={8}>
														delayed entries
													</text>
												) : null}
											</g>
										));
									})()}
								</svg>
								<div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, borderTop: `1px solid ${C.ring}`, paddingTop: 5 }}>
									<span style={{ fontFamily: MONO, fontSize: 9.5, color: 'var(--osd-accent)', letterSpacing: '0.05em' }}>
										{s.profile.join(' · ')}
									</span>
									<span style={{ fontFamily: MONO, fontSize: 9.5, color: C.muted }}>
										{premium(s) > 0 ? `+${premium(s)} premium` : 'cost = member points'}
									</span>
								</div>
								<div style={{ fontFamily: MONO, fontSize: 10.5, lineHeight: 1.3, color: C.muted, marginTop: 3 }}>{s.read}</div>
							</div>
						))}
					</div>
					<div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 12, paddingTop: 8, borderTop: `1px solid ${C.ring}` }}>
						cost ≥ member points on every record — the premium is the difference · the eight situations of the scorecard
						are exactly these eight squad ids: the roster and the catalogue are one list
					</div>
				</div>
			</Frame>
		</div>
		<Footer />
	</div>
);

export default Squads;
