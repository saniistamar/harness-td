import type { Page } from '@open-slide/core';
import { content } from '../../data';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const Scorecard: Page = () => (
	<div style={base}>
		<Head
			kicker="14 · the comparison"
			title="every family has a counter"
			lede="The scorecard principle, not a match report: each weapon family answers some squads and folds to others, and the fold must read at game speed. Mixed holds most situations and pays for both weapons in energy."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 14 — THE SCORECARD PRINCIPLE">
					<div style={{ padding: '18px 24px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 14 }}>
						<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
							{content.weapons.map((weapon) => (
								<div key={weapon.id} style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '12px 14px', minWidth: 0 }}>
									<div style={{ fontFamily: DISPLAY, fontSize: 24, fontWeight: 600 }}>{weapon.name}</div>
									<div style={{ fontFamily: MONO, fontSize: 10, color: 'var(--osd-accent)', marginTop: 3 }}>{weapon.shape} · energy {weapon.energy}</div>
									<div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 6, lineHeight: 1.5 }}>{weapon.note}</div>
								</div>
							))}
						</div>
						<div style={{ border: `1px solid ${C.ring}`, background: C.node, padding: '14px 16px', flex: 1, minHeight: 0 }}>
							<div style={{ ...labelStyle, fontSize: 11 }}>the principle</div>
							<div style={{ ...monoStyle, fontSize: 13, color: C.ivory, marginTop: 8, lineHeight: 1.7 }}>
								a program commits to a family: it answers some squads and folds to others
								<br />
								the fold is legible at game speed — glyph and formation carry it, never a printed reason
								<br />
								each family carries at least one squad it loses to · the roster of folds is the balance surface
							</div>
						</div>
						<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
							<div style={{ border: `1px solid var(--osd-accent)`, background: C.node, padding: '11px 14px' }}>
								<div style={{ ...labelStyle, fontSize: 10 }}>mixed</div>
								<div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 5, lineHeight: 1.55 }}>
									wires two families and holds most situations · both wired weapons draw energy even when
									idle — breadth pays for itself in energy, and the shared cap prices the breadth
								</div>
							</div>
							<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '11px 14px' }}>
								<div style={{ ...labelStyle, fontSize: 10 }}>the read</div>
								<div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 5, lineHeight: 1.55 }}>
									the scorecard measures the live planner against the whole roster · bounds, not exact
									zeros · a candidate must beat every fold, not average over them
								</div>
							</div>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule">
				Four weapon families, each with a squad it folds to; a wave clear packs and folds to the tank
				column; the grenade’s worst read is a fast squad; mixed pays for both of its weapons in
				energy. The folds are design, not data: the roster names the situations, the planner must
				answer them.
			</Margin>
			<Margin kind="rule">
				The contrast table is the designer’s balance surface, not a spectator score: it says which
				situation punishes which family, so a program choice stays a readable commitment at game speed.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Scorecard;
