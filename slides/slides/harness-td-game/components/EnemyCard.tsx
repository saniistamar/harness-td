import Claim, { type ClaimKind } from './Claim';
import { C, DISPLAY, MONO, monoStyle } from '../theme';

export type EnemyShape = 'triangle' | 'fork' | 'hexagon' | 'ring';

type EnemyCardProps = {
	name: string;
	shape: EnemyShape;
	hitbox: string;
	points: number;
	hp: string;
	speed: string;
	leak: string;
	bounty: string;
	tags: string;
	note: string;
	claim?: ClaimKind;
	hitboxNote?: string;
};

export function EnemyGlyph({ shape, scale = 1 }: { shape: EnemyShape; scale?: number }) {
	return (
		<g transform={`scale(${scale})`}>
			<Shape shape={shape} />
		</g>
	);
}

function Shape({ shape }: { shape: EnemyShape }) {
	const common = { fill: 'none', stroke: C.ivory, strokeWidth: 3, strokeLinecap: 'round' as const };
	return (
		<g>
			{shape === 'triangle' ? <path {...common} d="M0 -26 L22 18 L-22 18 Z" /> : null}
			{shape === 'fork' ? (
				<path {...common} d="M0 38 L0 -8 M-17 -24 L-17 6 M0 -30 L0 6 M17 -24 L17 6 M-19 -8 L19 -8" />
			) : null}
			{shape === 'hexagon' ? (
				<path {...common} d="M0 -30 L26 -15 L26 15 L0 30 L-26 15 L-26 -15 Z" />
			) : null}
			{shape === 'ring' ? (
				<>
					<circle {...common} r={24} />
					<path {...common} d="M-32 12 A 32 32 0 0 1 32 12 M-38 20 L38 20" />
				</>
			) : null}
			<circle cx={0} cy={0} r={2.5} fill={C.muted} />
		</g>
	);
}

export default function EnemyCard({
	name,
	shape,
	hitbox,
	points,
	hp,
	speed,
	leak,
	bounty,
	tags,
	note,
	claim = 'proposed',
	hitboxNote = 'authored polygon · sim and renderer share it',
}: EnemyCardProps) {
	return (
		<div
			style={{
				border: `1px solid ${C.ring}`,
				borderRadius: 'var(--osd-radius)',
				background: C.surface,
				padding: 16,
				display: 'flex',
				gap: 18,
				minWidth: 0,
			}}
		>
			<div style={{ width: 150, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
				<svg viewBox="-80 -80 160 160" style={{ width: '100%', display: 'block' }} aria-hidden>
					<circle cx={0} cy={0} r={62} fill="none" stroke={C.ring} strokeDasharray="4 6" />
					<Shape shape={shape} />
					<path d={hitbox} fill="none" stroke={C.amberDeep} strokeWidth={1.5} strokeDasharray="3 4" />
				</svg>
				<div style={{ fontFamily: MONO, fontSize: 9, lineHeight: 1.35, color: C.muted }}>{hitboxNote}</div>
			</div>
			<div style={{ flex: 1, minWidth: 0 }}>
				<div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
					<Claim kind={claim} />
					<span style={{ fontFamily: DISPLAY, fontSize: 30, fontWeight: 600 }}>{name}</span>
					<span style={{ fontFamily: MONO, fontSize: 12, color: 'var(--osd-accent)', marginLeft: 'auto' }}>{points} pt</span>
				</div>
				<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8, marginTop: 12 }}>
					{(
						[
							['hp', hp],
							['speed', speed],
							['leak', leak],
							['bounty', bounty],
						] as const
					).map(([k, v]) => (
						<div key={k} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 6 }}>
							<div style={{ fontFamily: MONO, fontSize: 9, color: C.muted, letterSpacing: '0.1em' }}>{k}</div>
							<div style={{ fontFamily: MONO, fontSize: 18, color: C.ivory }}>{v}</div>
						</div>
					))}
				</div>
				<div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 10 }}>
					<span style={{ color: 'var(--osd-accent)' }}>{tags}</span> · {note}
				</div>
			</div>
		</div>
	);
}
