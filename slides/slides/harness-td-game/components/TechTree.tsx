import { C, MONO } from '../theme';

type State = 'owned' | 'available' | 'locked';

type Node = {
	id: string;
	x: number;
	y: number;
	label: string;
	sub: string;
	state: State;
	cost?: string;
};

const W = 176;
const H = 52;

const NODES: Node[] = [
	{ id: 'energy1', x: 170, y: 24, label: 'energy I', sub: 'cap +2', state: 'owned' },
	{ id: 'energy2', x: 430, y: 24, label: 'energy II', sub: 'cap +4', state: 'available', cost: '180' },
	{ id: 'energy3', x: 690, y: 24, label: 'energy III', sub: 'cap +6', state: 'locked', cost: '420' },
	{ id: 'mod1', x: 170, y: 104, label: 'modules I', sub: 'cap +1', state: 'owned' },
	{ id: 'mod2', x: 430, y: 104, label: 'modules II', sub: 'cap +1', state: 'available', cost: '360' },
	{ id: 'beam', x: 170, y: 196, label: 'beam', sub: 'hitscan', state: 'owned' },
	{ id: 'beam2', x: 430, y: 196, label: 'beam II', sub: 'pierce', state: 'available', cost: '260' },
	{ id: 'bullet', x: 170, y: 276, label: 'bullet', sub: 'projectile', state: 'owned' },
	{ id: 'bullet2', x: 430, y: 276, label: 'bullet II', sub: 'cycle', state: 'locked', cost: '220' },
	{ id: 'wave', x: 690, y: 196, label: 'wave', sub: 'cone', state: 'owned' },
	{ id: 'wave2', x: 950, y: 196, label: 'wave II', sub: 'widen', state: 'locked', cost: '300' },
	{ id: 'grenade', x: 690, y: 276, label: 'grenade', sub: 'splash', state: 'available', cost: '200' },
	{ id: 'grenade2', x: 950, y: 276, label: 'grenade II', sub: 'cluster', state: 'locked', cost: '360' },
	{ id: 'if', x: 170, y: 370, label: 'value.if', sub: 'select', state: 'available', cost: '120' },
	{ id: 'target', x: 430, y: 370, label: 'target modes', sub: 'advanced', state: 'owned' },
	{ id: 'decide', x: 690, y: 370, label: 'decide', sub: 'oracle', state: 'owned' },
];

const EDGES: Array<[string, string]> = [
	['energy1', 'energy2'],
	['energy2', 'energy3'],
	['mod1', 'mod2'],
	['beam', 'beam2'],
	['bullet', 'bullet2'],
	['wave', 'wave2'],
	['grenade', 'grenade2'],
	['if', 'target'],
	['target', 'decide'],
];

const byId = new Map(NODES.map((n) => [n.id, n]));

function edgePath(a: Node, b: Node): string {
	const x1 = a.x + W;
	const y1 = a.y + H / 2;
	const x2 = b.x;
	const y2 = b.y + H / 2;
	const mid = (x1 + x2) / 2;
	return `M${x1} ${y1} L${mid} ${y1} L${mid} ${y2} L${x2} ${y2}`;
}

function fill(state: State): string {
	if (state === 'owned') return C.ivory;
	return 'transparent';
}

function stroke(state: State): string {
	if (state === 'owned') return C.ivory;
	if (state === 'available') return 'var(--osd-accent)';
	return C.muted;
}

export default function TechTree() {
	return (
		<svg viewBox="0 0 1140 450" style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden>
			{(
				[
					['ENERGY', 50],
					['MODULES', 130],
					['WEAPONS', 262],
					['UTILITY', 396],
				] as const
			).map(([label, y]) => (
				<text key={label} x={8} y={y} fill={C.muted} fontFamily={MONO} fontSize={10} letterSpacing={1.6}>
					{label}
				</text>
			))}
			{EDGES.map(([from, to]) => {
				const a = byId.get(from);
				const b = byId.get(to);
				if (!a || !b) return null;
				return <path key={`${from}-${to}`} d={edgePath(a, b)} fill="none" stroke={C.ring} strokeWidth={1.5} />;
			})}
			{NODES.map((n) => (
				<g key={n.id}>
					<rect
						x={n.x}
						y={n.y}
						width={W}
						height={H}
						rx={4}
						fill={fill(n.state)}
						stroke={stroke(n.state)}
						strokeWidth={n.state === 'available' ? 1.8 : 1.2}
						strokeDasharray={n.state === 'locked' ? '4 4' : undefined}
					/>
					<text
						x={n.x + 10}
						y={n.y + 21}
						fill={n.state === 'owned' ? C.ground : n.state === 'available' ? C.ivory : C.muted}
						fontFamily={MONO}
						fontSize={12}
						fontWeight={600}
					>
						{n.label}
					</text>
					<text
						x={n.x + 10}
						y={n.y + 39}
						fill={n.state === 'owned' ? C.ring : C.muted}
						fontFamily={MONO}
						fontSize={9}
					>
						{n.sub}
					</text>
					{n.cost ? (
						<text
							x={n.x + W - 10}
							y={n.y + 21}
							textAnchor="end"
							fill={n.state === 'locked' ? C.muted : 'var(--osd-accent)'}
							fontFamily={MONO}
							fontSize={10}
						>
							{n.cost}c
						</text>
					) : null}
				</g>
			))}
			<text x={8} y={438} fill={C.muted} fontFamily={MONO} fontSize={9} letterSpacing={0.6}>
				filled owned · hollow available · dashed locked · costs in credits · one wallet
			</text>
		</svg>
	);
}
