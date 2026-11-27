import type { Page } from '@open-slide/core';
import { content } from '../../data';
import Claim from '../components/Claim';
import type { EnemyShape } from '../components/EnemyCard';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import SquadCard from '../components/SquadCard';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const shapeById = new Map(content.enemies.map((enemy) => [enemy.id, enemy.glyph as EnemyShape]));
const pointsById = new Map(content.enemies.map((enemy) => [enemy.id, enemy.points]));

const toCard = (squad: (typeof content.squads)[number]) => ({
	name: squad.name,
	cost: squad.cost,
	profile: squad.profile.map((tag) => tag.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase()).join(' · '),
	read: squad.read,
	members: squad.members.map((member) => ({
		shape: shapeById.get(member.enemy)!,
		x: member.x,
		y: member.y,
		delay: member.delay ? `${member.delay}` : undefined,
	})),
});

// One example argues the formation; the catalog holds all eight.
const SQUAD = toCard(content.squads.find((squad) => squad.id === 'swarm-line')!);
const premium = (squad: (typeof content.squads)[number]) =>
	squad.cost - squad.members.reduce((sum, member) => sum + (pointsById.get(member.enemy) ?? 0), 0);
const premiumOf = (id: string) => premium(content.squads.find((squad) => squad.id === id)!);

const READS = [
	['all-swarm', 'many cheap bodies', 'single-target fire'],
	['shield-front', 'a beam-resistant front', 'a beam-only program'],
	['pincer', 'two approach bearings', 'one static arc'],
	['elite-escort', 'one hard body, many escorts', 'a defense with no burst'],
	['saturation', 'many medium bodies', 'a mixed defense’s split attention'],
] as const;

const Squads: Page = () => (
	<div style={base}>
		<Head
			kicker="04 · the squads"
			title="the AI buys formations, not bodies"
			lede="A squad is a premade shape with a point cost, an authored score and a composite profile. One spawn spends one slot. The catalog holds the full menu; the planner picks a multiset from it at the boundary."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 04 — PREMADE FORMATIONS">
					<div style={{ padding: '16px 22px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 12 }}>
						<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, flex: '0 0 auto' }}>
							<SquadCard {...SQUAD} />
							<div style={{ border: `1px solid ${C.ring}`, background: C.node, padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
									<span style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: 600 }}>the rest is data</span>
									<span style={{ ...monoStyle, fontSize: 11, color: 'var(--osd-accent)', marginLeft: 'auto' }}>the planner picks a multiset</span>
								</div>
								<div style={{ ...monoStyle, fontSize: 13, color: C.ivory }}>
									{content.squads.length} squads · each is members + offsets + delays + profile + score + cost
								</div>
								<div style={{ ...monoStyle, fontSize: 10, color: C.muted }}>
									swarm line · shield wall · pincer · tank column · elite escort · fast · saturation · mixed
									<br />
									this document argues the formation rule · the multiset may repeat a squad
								</div>
							</div>
						</div>
						<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '11px 14px', flex: 1, minHeight: 0 }}>
							<div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
								<span style={labelStyle}>the composite profile is the AI’s read</span>
								<Claim kind="proposed" />
								<span style={{ ...monoStyle, fontSize: 10, color: C.muted, marginLeft: 'auto' }}>one slot · one squad · one cost</span>
							</div>
							<div style={{ display: 'grid', gridTemplateColumns: '1fr 1.1fr 1.1fr', gap: '5px 14px', marginTop: 9 }}>
								<span style={{ fontFamily: MONO, fontSize: 9, color: C.muted, letterSpacing: '0.1em' }}>profile</span>
								<span style={{ fontFamily: MONO, fontSize: 9, color: C.muted, letterSpacing: '0.1em' }}>shape</span>
								<span style={{ fontFamily: MONO, fontSize: 9, color: C.muted, letterSpacing: '0.1em' }}>punishes</span>
								{READS.map(([profile, shape, punishes]) => (
									<div key={profile} style={{ display: 'contents' }}>
										<span style={{ fontFamily: MONO, fontSize: 11, color: 'var(--osd-accent)', borderTop: `1px solid ${C.ring}`, paddingTop: 5 }}>{profile}</span>
										<span style={{ ...monoStyle, fontSize: 11, color: C.ivory, borderTop: `1px solid ${C.ring}`, paddingTop: 5 }}>{shape}</span>
										<span style={{ ...monoStyle, fontSize: 11, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 5 }}>{punishes}</span>
									</div>
								))}
							</div>
						</div>
						<div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
							<span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>
								<span style={{ color: 'var(--osd-accent)' }}>cost = member points + a formation premium</span> · swarm line {premiumOf('swarm-line')} · shield wall {premiumOf('shield-wall')} · pincer {premiumOf('pincer')}
							</span>
							<span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>
								the elite flavor becomes an escort profile, not a separate roll
							</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/014 D1; harness-td/018 D1">
				<Claim kind="proposed" />
				A squad is data: members, offsets, delays, profile tags, an authored score, point cost. Cost is
				member points plus a formation premium. The planner never invents a formation; it chooses
				squads the designer authored, within the budget, cheapest-first.
			</Margin>
			<Margin kind="source" cite="harness-td/006 D2; harness-td/018 D1">
				<Claim kind="settled" />
				The old elite and event flavor moves here: an elite escort is a squad profile, not a separate
				wave roll. The hidden chain breaks the top-band tie; the nonce seeds the bearings.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Squads;
