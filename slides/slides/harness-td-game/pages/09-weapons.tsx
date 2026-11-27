import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import WeaponWire from '../components/WeaponWire';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const FAMILIES = [
	['beam', 'hitscan', 'range · precision · front-arc shields resist'],
	['bullet', 'projectile', 'cheap · single target · weak into swarms'],
	['wave', 'cone', 'short range · multi-hit · clears packs'],
	['grenade', 'splash', 'slow · area denial · punishes clumps'],
] as const;

const Weapons: Page = () => (
	<div style={base}>
		<Head
			kicker="09 · the weapons"
			title="a weapon is a node"
			lede="Four families are value nodes. They plug into the fire node’s weapon input. value.if selects between them, so one fire node can switch mid-program."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 09 — WEAPON WIRING">
					<div style={{ padding: '14px 20px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 10 }}>
						<div style={{ flex: 1, minHeight: 0 }}>
							<WeaponWire />
						</div>
						<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
							{FAMILIES.map(([name, shape, note]) => (
								<div key={name} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 7 }}>
									<div style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: 600 }}>{name}</div>
									<div style={{ fontFamily: MONO, fontSize: 10, color: 'var(--osd-accent)', marginTop: 2 }}>{shape}</div>
									<div style={{ ...monoStyle, fontSize: 9, color: C.muted, marginTop: 4 }}>{note}</div>
								</div>
							))}
						</div>
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 8, display: 'flex', justifyContent: 'space-between', gap: 14 }}>
							<span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>
								<Claim kind="proposed" />upgraded variants are separate unlocked node types · higher energy, better stats
								<br />
								both wired weapon nodes draw energy whether selected or not — breadth competes with depth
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
			<Margin kind="source" cite="language/registry.rs:101-120; harness-td/014 D5">
				<Claim kind="settled" />
				The current fire node carries a bolt/shell enum field. The registry already types pins; the
				weapon input is the extension that makes the family a node.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Weapons;
