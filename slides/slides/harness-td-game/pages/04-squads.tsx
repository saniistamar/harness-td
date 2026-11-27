import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import SquadCard from '../components/SquadCard';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const SQUADS = [
	{
		name: 'swarm line',
		cost: 6,
		profile: 'all-swarm',
		read: 'punishes single-target fire',
		members: [
			{ shape: 'fork' as const, x: 60, y: 78 },
			{ shape: 'fork' as const, x: 110, y: 62 },
			{ shape: 'fork' as const, x: 160, y: 78 },
			{ shape: 'fork' as const, x: 210, y: 62 },
			{ shape: 'fork' as const, x: 85, y: 116 },
			{ shape: 'fork' as const, x: 185, y: 116 },
		],
	},
	{
		name: 'shield wall',
		cost: 22,
		profile: 'shield-front · tank-back',
		read: 'punishes a beam-only program',
		members: [
			{ shape: 'ring' as const, x: 150, y: 62 },
			{ shape: 'hexagon' as const, x: 105, y: 112 },
			{ shape: 'hexagon' as const, x: 195, y: 112 },
		],
	},
	{
		name: 'pincer',
		cost: 18,
		profile: 'pincer · split arc',
		read: 'punishes one static firing arc',
		members: [
			{ shape: 'triangle' as const, x: 55, y: 72 },
			{ shape: 'triangle' as const, x: 95, y: 100 },
			{ shape: 'triangle' as const, x: 205, y: 100 },
			{ shape: 'triangle' as const, x: 245, y: 72 },
			{ shape: 'hexagon' as const, x: 150, y: 124 },
		],
	},
];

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
			lede="A squad is a premade shape with a point cost and a composite profile. One slot spawns one squad. The catalog is the AI's menu."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 04 — PREMADE FORMATIONS">
					<div style={{ padding: '16px 22px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 12 }}>
						<div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, flex: '0 0 auto' }}>
							{SQUADS.map((squad) => (
								<SquadCard key={squad.name} {...squad} />
							))}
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
								<span style={{ color: 'var(--osd-accent)' }}>cost = member points + a formation premium</span> · swarm 0 · shield wall 2 · pincer 4
							</span>
							<span style={{ ...monoStyle, fontSize: 10, color: C.muted }}>
								the elite flavor becomes an escort profile, not a separate roll
							</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/014 D1">
				<Claim kind="proposed" />
				A squad is data: members, offsets, delays, profile tags, point cost. Cost is member points plus a
				formation premium. The AI never invents a formation; it chooses one the designer authored.
			</Margin>
			<Margin kind="source" cite="harness-td/006 D2; world.rs:113-190">
				<Claim kind="settled" />
				The old elite and event flavor moves here: an elite escort is a squad profile, not a separate
				wave roll. The hidden chain still breaks ties and sets bearings.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Squads;
