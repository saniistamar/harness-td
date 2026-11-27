import type { EnemyShape } from './EnemyCard';
import { EnemyGlyph } from './EnemyCard';
import Claim, { type ClaimKind } from './Claim';
import { C, DISPLAY, MONO, monoStyle } from '../theme';

export type SquadMember = {
	shape: EnemyShape;
	x: number;
	y: number;
	delay?: string;
};

type SquadCardProps = {
	name: string;
	cost: number;
	profile: string;
	read: string;
	members: SquadMember[];
	claim?: ClaimKind;
};

export default function SquadCard({ name, cost, profile, read, members, claim = 'proposed' }: SquadCardProps) {
	return (
		<div
			style={{
				border: `1px solid ${C.ring}`,
				borderRadius: 'var(--osd-radius)',
				background: C.surface,
				padding: 12,
				display: 'flex',
				flexDirection: 'column',
				minWidth: 0,
				gap: 6,
			}}
		>
			<div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
				<Claim kind={claim} />
				<span style={{ fontFamily: DISPLAY, fontSize: 22, fontWeight: 600 }}>{name}</span>
				<span style={{ fontFamily: MONO, fontSize: 11, color: 'var(--osd-accent)', marginLeft: 'auto' }}>{cost} pt</span>
			</div>
			<svg viewBox="0 0 300 170" style={{ width: '100%', height: 145, display: 'block' }} aria-hidden>
				<path d="M20 18 Q150 -4 280 18" fill="none" stroke={C.ring} strokeWidth={1} strokeDasharray="4 6" />
				<text x={150} y={12} textAnchor="middle" fill={C.muted} fontFamily={MONO} fontSize={8} letterSpacing={1.4}>
					SPAWN RIM
				</text>
				<path d="M150 34 L150 78" stroke={C.ring} strokeWidth={1} strokeDasharray="3 5" />
				{members.map((m, i) => (
					<g key={i} transform={`translate(${m.x} ${m.y})`}>
						<EnemyGlyph shape={m.shape} scale={0.52} />
						{m.delay ? (
							<text x={0} y={30} textAnchor="middle" fill={C.muted} fontFamily={MONO} fontSize={7}>
								{m.delay}
							</text>
						) : null}
					</g>
				))}
			</svg>
			<div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, borderTop: `1px solid ${C.ring}`, paddingTop: 6 }}>
				<span style={{ fontFamily: MONO, fontSize: 9, color: 'var(--osd-accent)', letterSpacing: '0.06em' }}>{profile}</span>
				<span style={{ ...monoStyle, fontSize: 9, color: C.muted, textAlign: 'right' }}>{read}</span>
			</div>
		</div>
	);
}
