import { C, DISPLAY, MONO } from '../theme';

type BoxProps = {
	x: number;
	y: number;
	w?: number;
	h?: number;
	kind: 'flow' | 'value' | 'weapon';
	title: string;
	cost: string;
	ports?: string;
};

function Box({ x, y, w = 200, h = 64, kind, title, cost, ports }: BoxProps) {
	const header = kind === 'flow' ? C.flowHeader : kind === 'weapon' ? C.amberDim : C.valueHeader;
	return (
		<g>
			<rect x={x} y={y} width={w} height={h} rx={4} fill={C.surface} stroke={C.ring} />
			<rect x={x} y={y} width={w} height={22} rx={4} fill={header} />
			<text x={x + 9} y={y + 15} fill={C.ivory} fontFamily={MONO} fontSize={9} letterSpacing={1.4}>
				{kind.toUpperCase()}
			</text>
			<text x={x + w - 9} y={y + 15} textAnchor="end" fill="var(--osd-accent)" fontFamily={MONO} fontSize={9}>
				{cost}
			</text>
			<text x={x + 10} y={y + 42} fill={C.ivory} fontFamily={DISPLAY} fontSize={21} fontWeight={600}>
				{title}
			</text>
			{ports ? (
				<text x={x + 10} y={y + h - 6} fill={C.muted} fontFamily={MONO} fontSize={8}>
					{ports}
				</text>
			) : null}
			<circle cx={x} cy={y + h / 2} r={4} fill={C.ground} stroke={C.ivory} strokeWidth={1.6} />
			<circle cx={x + w} cy={y + h / 2} r={4} fill={C.ground} stroke={C.ivory} strokeWidth={1.6} />
		</g>
	);
}

const line = (d: string, color: string, dash?: string) => (
	<path d={d} fill="none" stroke={color} strokeWidth={1.8} strokeDasharray={dash} />
);

export default function WeaponWire() {
	return (
		<svg viewBox="0 0 1040 400" style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden>
			<Box x={20} y={18} kind="value" title="has shield?" cost="2e" ports="out · bool" />
			<Box x={20} y={108} kind="weapon" title="beam" cost="6e" ports="out · weapon" />
			<Box x={20} y={198} kind="weapon" title="grenade" cost="8e" ports="out · weapon" />
			<Box x={20} y={288} kind="value" title="target" cost="1e" ports="out · target" />
			<Box x={330} y={150} kind="value" title="value.if" cost="2e" ports="cond · then · else" />
			<Box x={690} y={18} w={180} h={58} kind="flow" title="start" cost="0t" />
			<Box x={690} y={150} w={180} h={104} kind="flow" title="fire" cost="4t" ports="target · weapon" />

			{line('M220 50 L278 50 L278 178 L330 178', C.sage)}
			{line('M220 140 L290 140 L290 172 L330 172', C.amberDeep)}
			{line('M220 230 L290 230 L290 196 L330 196', C.amberDeep)}
			{line('M530 182 L600 182 L600 196 L690 196', C.amberDeep)}
			{line('M220 320 L660 320 L660 228 L690 228', C.amberDeep, '4 5')}
			{line('M780 76 L780 150', C.ivory)}

			<text x={236} y={70} fill={C.sage} fontFamily={MONO} fontSize={8}>cond</text>
			<text x={236} y={134} fill={C.amberDeep} fontFamily={MONO} fontSize={8}>then</text>
			<text x={236} y={224} fill={C.amberDeep} fontFamily={MONO} fontSize={8}>else</text>
			<text x={548} y={176} fill={C.amberDeep} fontFamily={MONO} fontSize={8}>weapon</text>
			<text x={380} y={338} fill={C.muted} fontFamily={MONO} fontSize={8}>target · one wire into fire</text>

			<text x={24} y={380} fill={C.muted} fontFamily={MONO} fontSize={9}>
				the condition is a value · the branch is a value · one fire node stays in the frame
			</text>
		</svg>
	);
}
