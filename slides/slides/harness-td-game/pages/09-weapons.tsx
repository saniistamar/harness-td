import type { Page } from '@open-slide/core';
import content from '../../../content/content.json';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import WeaponWire from '../components/WeaponWire';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

// One record argues the shape; the database deck tabulates all four.
const WEAPON = content.weapons.find((weapon) => weapon.id === 'beam')!;

const Weapons: Page = () => (
	<div style={base}>
		<Head
			kicker="09 · the weapons"
			title="a weapon is a node"
			lede="Four families are value nodes. They plug into the fire node’s weapon input. value.if selects between them, so one fire node can switch mid-program. The family records live in the harness-td-content database."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 09 — WEAPON WIRING">
					<div style={{ padding: '14px 20px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 10 }}>
						<div style={{ flex: 1, minHeight: 0 }}>
							<WeaponWire />
						</div>
						<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
							<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 7, display: 'flex', alignItems: 'baseline', gap: 12 }}>
								<div style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: 600 }}>{WEAPON.name}</div>
								<div style={{ fontFamily: MONO, fontSize: 10, color: 'var(--osd-accent)' }}>{WEAPON.shape}</div>
								<div style={{ fontFamily: MONO, fontSize: 10, color: C.ivory }}>energy {WEAPON.energy}</div>
							<div style={{ fontFamily: MONO, fontSize: 10, color: C.ivory }}>lead {WEAPON.leadBehavior} · {WEAPON.leadFactor}</div>
								<div style={{ ...monoStyle, fontSize: 9, color: C.muted, marginLeft: 'auto', textAlign: 'right' }}>{WEAPON.note}</div>
							</div>
							<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 7 }}>
								<div style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: 600 }}>the rest is data</div>
								<div style={{ ...monoStyle, fontSize: 9, color: C.muted, marginTop: 4 }}>
									{content.weapons.length} families · one value node each · every record carries family, shape, energy, lead and a note · deck: harness-td-content
								</div>
							</div>
						</div>
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 8, display: 'flex', justifyContent: 'space-between', gap: 14 }}>
							<span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>
								<Claim kind="proposed" />upgraded variants are separate unlocked node types · higher energy, better stats
								<br />
								both wired weapon nodes count toward the load-time allocation — breadth competes with depth
								<br />
								value.lead takes a weapon · the descriptor carries lead: direct | speed | none
							</span>
							<span style={{ ...monoStyle, fontSize: 10, color: 'var(--osd-accent)' }}>
								the fire node stays in the frame · the weapon changes underneath it
							</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/014 D5">
				<Claim kind="proposed" />
				The fire node has a weapon input, not a projectile enum. A weapon node carries the family, the
				stats and the energy cost. <span style={{ color: 'var(--osd-accent)' }}>value.if</span> makes
				the choice a value.
			</Margin>
			<Margin kind="source" cite="htd-kernel/src/language.rs:27-31; harness-td/014 D5">
				<Claim kind="settled" />
				The current fire node carries a bolt/shell enum field. The registry already types pins; the
				weapon input is the extension that makes the family a node.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Weapons;
