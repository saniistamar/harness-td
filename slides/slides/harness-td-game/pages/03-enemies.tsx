import type { Page } from '@open-slide/core';
import { content } from '../../data';
import Claim from '../components/Claim';
import EnemyCard, { type EnemyShape } from '../components/EnemyCard';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, base, monoStyle } from '../theme';

const toCard = (enemy: (typeof content.enemies)[number]) => ({
	name: enemy.name,
	shape: enemy.glyph as EnemyShape,
	hitbox: enemy.hitbox,
	points: enemy.points,
	hp: `${enemy.hp}`,
	speed: String(Number(enemy.speed.toFixed(2))),
	leak: `−${enemy.leak}`,
	bounty: `${enemy.bounty}`,
	tags: enemy.tags.map((tag) => tag.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()).join(' · '),
	note: enemy.note,
});

// One example argues the record; the catalog tabulates the rest.
const ENEMY = toCard(content.enemies.find((enemy) => enemy.id === 'chaser')!);
const CATALOG = `${content.enemies.length} enemies · ${content.squads.length} squads · ${content.weapons.length} weapons · ${content.techTree.length} tech nodes · ${content.waves.anchors.length} anchors, endless past the last · ${content.nodes.length} program nodes`;

const Enemies: Page = () => (
	<div style={base}>
		<Head
			kicker="03 · the enemies"
			title="an enemy is a record"
			lede="No archetype enum. The record carries the glyph, the authored hitbox, the stats, the point cost and the tags. One example argues it here; the catalog holds the rest."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 03 — THE CATALOG">
					<div style={{ padding: '18px 22px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 12 }}>
						<EnemyCard {...ENEMY} />
						<div style={{ border: `1px solid ${C.ring}`, background: C.node, padding: '12px 16px', flex: 1, minHeight: 0 }}>
							<div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
								<span style={{ fontFamily: 'Saira Condensed', fontSize: 22, fontWeight: 600 }}>the rest is data</span>
								<span style={{ ...monoStyle, fontSize: 11, color: 'var(--osd-accent)', marginLeft: 'auto' }}>data, not code</span>
							</div>
							<div style={{ ...monoStyle, fontSize: 13, color: C.ivory, marginTop: 8 }}>{CATALOG}</div>
							<div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 6 }}>
								every record is authored data · this document argues why they are records
							</div>
						</div>
						<div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, borderTop: `1px solid ${C.ring}`, paddingTop: 9 }}>
							<span style={{ ...monoStyle, fontSize: 11, color: C.muted }}>
								the dashed amber outline is the hitbox · the sim tests it · the renderer draws it
							</span>
							<span style={{ ...monoStyle, fontSize: 11, color: C.muted }}>
								<span style={{ color: 'var(--osd-accent)' }}>hp · speed</span> are catalog values; the wave budget buys more squads, not bigger numbers
							</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/014 D2">
				<Claim kind="proposed" />
				Enemies are data, not code. A new enemy is a new record and a new hitbox, not a new branch in
				the sim. The records are public: the agent queries them, the AI reads them, the browser draws them.
			</Margin>
			<Margin kind="source" cite="htd-web DESIGN.md § Shapes; harness-td/018 R31">
				<Claim kind="settled" />
				The current four shapes and their stats are the first records. The authored hitbox is the shape
				grammar — the shield's arc encodes its front arc; the renderer draws it.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Enemies;
