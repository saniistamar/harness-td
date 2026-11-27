import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import EnemyCard from '../components/EnemyCard';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, base, monoStyle } from '../theme';

const ENEMIES = [
	{
		name: 'chaser',
		shape: 'triangle' as const,
		hitbox: 'M0 -30 L28 24 L-28 24 Z',
		points: 2,
		hp: '3',
		speed: '0.8',
		leak: '−5',
		bounty: '1',
		tags: 'fast · single',
		note: 'the first read; a beam or bullet answers it',
	},
	{
		name: 'swarm',
		shape: 'fork' as const,
		hitbox: 'M-22 -28 L22 -28 L22 10 L-22 10 Z',
		points: 1,
		hp: '1.5',
		speed: '1.33',
		leak: '−3',
		bounty: '1',
		tags: 'fast · thin',
		note: 'one body is cheap; the formation is the threat',
	},
	{
		name: 'tank',
		shape: 'hexagon' as const,
		hitbox: 'M0 -36 L32 -18 L32 18 L0 36 L-32 18 L-32 -18 Z',
		points: 6,
		hp: '9',
		speed: '0.53',
		leak: '−10',
		bounty: '3',
		tags: 'slow · heavy',
		note: 'a wide hull catches splash; a bullet does not care',
	},
	{
		name: 'shield',
		shape: 'ring' as const,
		hitbox: 'M-34 6 A 34 34 0 0 1 34 6 L34 24 L-34 24 Z',
		points: 8,
		hp: '24',
		speed: '0.4',
		leak: '−15',
		bounty: '4',
		tags: 'shield · beam-resistant',
		note: 'the front arc is authored; it is the reason to switch weapons',
	},
];

const Enemies: Page = () => (
	<div style={base}>
		<Head
			kicker="03 · the enemies"
			title="an enemy is a record"
			lede="No archetype enum. The catalog carries the glyph, the authored hitbox, the stats, the point cost and the tags. The sim and the renderer read the same record."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 03 — THE CATALOG">
					<div style={{ padding: '18px 22px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 12 }}>
						<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, flex: 1, minHeight: 0 }}>
							{ENEMIES.map((enemy) => (
								<EnemyCard key={enemy.name} {...enemy} />
							))}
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
				the sim. The catalog is public: the agent queries it, the AI reads it, the browser draws it.
			</Margin>
			<Margin kind="source" cite="world.rs:113-190; htd-web DESIGN.md § Shapes">
				<Claim kind="settled" />
				The current four shapes and their stats are the first records. The authored hitbox is the new
				part; the shape vocabulary stays.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Enemies;
