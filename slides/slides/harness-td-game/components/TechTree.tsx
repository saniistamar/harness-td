import { content } from '../../data';
import { C, MONO } from '../theme';

type State = 'owned' | 'available' | 'locked';

type Spec = {
	id: string;
	label: string;
	branch: string;
	tier: number;
	cost: number;
	prerequisites: string[];
	effect: { kind: string; amount?: number; weapon?: string };
	ladder?: { growth: number; bound?: number };
};

const tree = content.techTree as Spec[];
const shapeById = new Map(content.weapons.map((weapon) => [weapon.id, weapon.shape]));

// The records are authored data; the reading demo — which
// nodes are owned, available, locked — is sketched here.
const OWNED: Record<string, true> = { energy1: true, mod1: true, beam: true, bullet: true, wave: true, target: true, decide: true };
const AVAILABLE: Record<string, true> = { energy2: true, mod2: true, beam2: true, grenade: true, if: true, energyTier: true, moduleTier: true };

const W = 176;
const H = 52;
const X0 = 170;
const DX = 260;
const ROW_Y: Record<string, number> = { energy: 24, modules: 104, weapons: 196, utility: 370 };

// First appearance of each weapon id fixes its family's column pair and sub-row.
const weaponOrder = [
	...new Set(
		tree
			.filter((node) => node.effect.kind === 'unlockWeapon' && typeof node.effect.weapon === 'string')
			.map((node) => node.effect.weapon as string),
	),
];

// Rank within a row: the nodes of a branch, stably sorted by tier.
const rank = new Map<string, number>();
for (const branch of ['energy', 'modules', 'utility']) {
	tree
		.filter((node) => node.branch === branch)
		.sort((a, b) => a.tier - b.tier)
		.forEach((node, i) => rank.set(node.id, i));
}

function place(node: Spec): { x: number; y: number } {
	if (node.effect.kind === 'unlockWeapon' && typeof node.effect.weapon === 'string') {
		const family = weaponOrder.indexOf(node.effect.weapon);
		return {
			x: X0 + Math.floor(family / 2) * 520 + (node.tier - 1) * DX,
			y: ROW_Y.weapons + (family % 2) * 80,
		};
	}
	return { x: X0 + (rank.get(node.id) ?? 0) * DX, y: ROW_Y[node.branch] ?? ROW_Y.utility };
}

function caption(node: Spec): string | undefined {
	if (node.effect.kind === 'raiseEnergyCap' || node.effect.kind === 'raiseModuleCap') {
		if (node.ladder) return `cap +${node.effect.amount} · ×${node.ladder.growth}${node.ladder.bound ? ` · bound ${node.ladder.bound}` : ''}`;
		return `cap +${node.effect.amount}`;
	}
	if (node.effect.kind === 'unlockWeapon' && node.tier === 1) return shapeById.get(node.effect.weapon as string);
	return undefined;
}

type Node = {
	id: string;
	x: number;
	y: number;
	label: string;
	sub?: string;
	state: State;
	cost?: string;
};

const NODES: Node[] = tree.map((node) => {
	const { x, y } = place(node);
	return {
		id: node.id,
		x,
		y,
		label: node.label,
		sub: caption(node),
		state: OWNED[node.id] ? 'owned' : AVAILABLE[node.id] ? 'available' : 'locked',
		cost: node.cost > 0 ? `${node.cost}` : undefined,
	};
});

const EDGES: Array<[string, string]> = tree.flatMap((node) => node.prerequisites.map((p) => [p, node.id] as [string, string]));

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
					{n.sub ? (
						<text x={n.x + 10} y={n.y + 39} fill={n.state === 'owned' ? C.ring : C.muted} fontFamily={MONO} fontSize={9}>
							{n.sub}
						</text>
					) : null}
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
				the authored tree, tiers included · filled owned · hollow available · dashed locked · costs in credits
			</text>
		</svg>
	);
}
