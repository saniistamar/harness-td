import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Table, { type Col } from '../components/Table';
import content from '../../../content/content.json';
import { C, MONO, base, monoStyle } from '../theme';

const fireOptions =
	content.nodes.find((n) => n.key === 'flow.fire')?.fields.find((f) => f.key === 'projectile')?.options ?? [];
const leadOptions =
	content.nodes.find((n) => n.key === 'value.lead')?.fields.find((f) => f.key === 'projectile')?.options ?? [];

const cols: Col[] = [
	{ key: 'id', label: 'id · projectile key', width: 0.9 },
	{ key: 'family', label: 'family', width: 0.7 },
	{ key: 'name', label: 'name', width: 0.7 },
	{ key: 'shape', label: 'shape', width: 0.8 },
	{ key: 'energy', label: 'energy', width: 0.5, align: 'center' },
	{ key: 'lead', label: 'lead · behavior/factor', width: 0.8, align: 'center' },
	{ key: 'unlock', label: 'unlock tech', width: 0.8 },
	{ key: 'note', label: 'note', width: 2.6 },
];

const Weapons: Page = () => (
	<div style={base}>
		<Head
			kicker="05 · weapons"
			title="four families"
			lede="The id is the key the program language wires into flow.fire and value.lead; the family is the deck's tactical axis. Energy is the draw on the module's budget, wired or not."
		/>
		<div style={{ marginTop: 24, flex: 1, minHeight: 0 }}>
			<Frame tag="ARTIFACT 05 — THE WEAPON TABLE">
				<div style={{ padding: '18px 22px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
					<Table cols={cols} rows={content.weapons.map((w) => [w.id, w.family, w.name, w.shape, w.energy, `${w.leadBehavior} · ${w.leadFactor}`, w.unlock, w.note])} />
					<div style={{ flex: 1 }} />
					<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
						<div style={{ border: `1px solid ${C.ring}`, background: C.node, borderRadius: 'var(--osd-radius)', padding: '12px 14px' }}>
							<div style={{ ...monoStyle, fontSize: 12, color: C.muted }}>
								<Claim kind="settled" />
								flow.fire wires <span style={{ color: 'var(--osd-accent)' }}>{fireOptions.join(' · ')}</span> — exactly the
								sim's implemented projectiles
							</div>
						</div>
						<div style={{ border: `1px solid ${C.ring}`, background: C.node, borderRadius: 'var(--osd-radius)', padding: '12px 14px' }}>
							<div style={{ ...monoStyle, fontSize: 12, color: C.muted }}>
								<Claim kind="settled" />
								value.lead binds the same set: <span style={{ color: 'var(--osd-accent)' }}>{leadOptions.join(' · ')}</span> —
								lead factors travel with the weapon record
							</div>
						</div>
					</div>
					<div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 12, paddingTop: 8, borderTop: `1px solid ${C.ring}` }}>
						<Claim kind="settled" />the cone is a weapon record outside the wired option set — the catalog holds it, the fire
						node does not list it
					</div>
				</div>
			</Frame>
		</div>
		<Footer />
	</div>
);

export default Weapons;
