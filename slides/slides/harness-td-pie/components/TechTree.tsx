import { content } from '../../data';
import { C, MONO } from '../theme';

type State = 'owned' | 'available' | 'locked';

type Node = {
	id: string;
	x: number;
	y: number;
	sub: string;
	state: State;
};

const W = 176;
const H = 52;

// The layout, captions and demo states are authored here; the node labels
// and costs are imported from the authored data.
const NODES: Node[] = [
	{ id: 'energy1', x: 170, y: 24, sub: 'cap +2', state: 'owned' },
	{ id: 'energy2', x: 430, y: 24, sub: 'cap +4', state: 'available' },
	{ id: 'energy3', x: 690, y: 24, sub: 'cap +6', state: 'locked' },
	{ id: 'energyTier', x: 950, y: 24, sub: 'cap +2 · repeat ×2', state: 'available' },
	{ id: 'mod1', x: 170, y: 104, sub: 'cap +1', state: 'owned' },
	{ id: 'mod2', x: 430, y: 104, sub: 'cap +1', state: 'available' },
	{ id: 'moduleTier', x: 950, y: 104, sub: 'cap +1 · repeat ×2 · bound 4', state: 'available' },
	{ id: 'beam', x: 170, y: 196, sub: 'hitscan', state: 'owned' },
	{ id: 'beam2', x: 430, y: 196, sub: 'pierce', state: 'available' },
	{ id: 'bullet', x: 170, y: 276, sub: 'projectile', state: 'owned' },
	{ id: 'bullet2', x: 430, y: 276, sub: 'cycle', state: 'locked' },
	{ id: 'wave', x: 690, y: 196, sub: 'cone', state: 'owned' },
	{ id: 'wave2', x: 950, y: 196, sub: 'widen', state: 'locked' },
	{ id: 'grenade', x: 690, y: 276, sub: 'splash', state: 'available' },
	{ id: 'grenade2', x: 950, y: 276, sub: 'cluster', state: 'locked' },
	{ id: 'if', x: 170, y: 370, sub: 'select', state: 'available' },
	{ id: 'target', x: 430, y: 370, sub: 'advanced', state: 'owned' },
	{ id: 'decide', x: 690, y: 370, sub: 'oracle', state: 'owned' },
];

// The edges are the data's prerequisites — no invented arrows.
const EDGES: Array<[string, string]> = content.techTree.flatMap((node) =>
	node.prerequisites.map((p) => [p, node.id] as [string, string]),
);

const metaById = new Map(content.techTree.map((node) => [node.id, node]));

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
			{NODES.map((n) => {
				const meta = metaById.get(n.id);
				const label = meta?.label ?? n.id;
				const cost = meta?.cost ?? 0;
				return (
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
						<text x={n.x + 10} y={n.y + 21} fill={n.state === 'owned' ? C.ground : n.state === 'available' ? C.ivory : C.muted} fontFamily={MONO} fontSize={12} fontWeight={600}>
							{label}
						</text>
						<text x={n.x + 10} y={n.y + 39} fill={n.state === 'owned' ? C.ring : C.muted} fontFamily={MONO} fontSize={9}>
							{n.sub}
						</text>
						{cost > 0 ? (
							<text x={n.x + W - 10} y={n.y + 21} textAnchor="end" fill={n.state === 'locked' ? C.muted : 'var(--osd-accent)'} fontFamily={MONO} fontSize={10}>
								{cost}c
							</text>
						) : null}
					</g>
				);
			})}
			<text x={8} y={438} fill={C.muted} fontFamily={MONO} fontSize={9} letterSpacing={0.6}>
				filled owned · hollow available · dashed locked · imports node labels and costs · one wallet
			</text>
		</svg>
	);
}
