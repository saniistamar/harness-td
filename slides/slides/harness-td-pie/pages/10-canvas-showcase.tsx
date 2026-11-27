import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

type Mode = 'strip' | 'inspector' | 'canvas';

const NODES: Record<Mode, Array<{ x: number; y: number; w: number; h: number; kind: 'flow' | 'value' | 'weapon'; title: string; cost: string }>> = {
	strip: [
		{ x: 20, y: 60, w: 150, h: 58, kind: 'flow', title: 'fire', cost: '4t · 1e' },
		{ x: 20, y: 140, w: 150, h: 44, kind: 'weapon', title: 'beam', cost: '6e' },
	],
	inspector: [
		{ x: 18, y: 26, w: 130, h: 58, kind: 'flow', title: 'rotate', cost: '6t · 1e' },
		{ x: 172, y: 26, w: 130, h: 58, kind: 'flow', title: 'fire', cost: '4t · 1e' },
		{ x: 18, y: 130, w: 130, h: 46, kind: 'value', title: 'value.if', cost: '2e' },
		{ x: 172, y: 130, w: 130, h: 46, kind: 'weapon', title: 'beam', cost: '6e' },
	],
	canvas: [
		{ x: 16, y: 20, w: 120, h: 54, kind: 'flow', title: 'decide', cost: '40t · 2e' },
		{ x: 168, y: 20, w: 120, h: 54, kind: 'flow', title: 'rotate', cost: '6t · 1e' },
		{ x: 320, y: 20, w: 120, h: 54, kind: 'flow', title: 'fire', cost: '4t · 1e' },
		{ x: 168, y: 120, w: 120, h: 46, kind: 'value', title: 'value.if', cost: '2e' },
		{ x: 320, y: 120, w: 120, h: 46, kind: 'weapon', title: 'beam', cost: '6e' },
		{ x: 16, y: 120, w: 120, h: 46, kind: 'flow', title: 'flow.target', cost: '1t · 1e' },
	],
};

const EDGES: Record<Mode, Array<[number, number, number, number]>> = {
	strip: [[170, 89, 170, 140]],
	inspector: [[148, 55, 172, 55], [237, 84, 237, 130], [83, 84, 83, 130]],
	canvas: [[136, 47, 168, 47], [288, 47, 320, 47], [228, 74, 228, 120], [380, 74, 380, 120], [76, 74, 76, 120]],
};

const LABELS: Record<Mode, string> = {
	strip: 'board strip · 260 px',
	inspector: 'inspector · 420 px',
	canvas: 'full canvas · 100%',
};

function MiniProgram({ mode }: { mode: Mode }) {
	const width = mode === 'canvas' ? 470 : mode === 'inspector' ? 320 : 190;
	return (
		<svg viewBox={`0 0 ${width} 190`} style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden preserveAspectRatio="xMinYMin meet">
			{EDGES[mode].map(([x1, y1, x2, y2], i) => (
				<path key={i} d={`M${x1} ${y1} L${x2} ${y2}`} stroke={C.ring} strokeWidth={1.4} strokeDasharray="4 4" />
			))}
			{NODES[mode].map((n, i) => (
				<g key={i}>
					<rect x={n.x} y={n.y} width={n.w} height={n.h} rx={3} fill={C.surface} stroke={C.ring} />
					<rect x={n.x} y={n.y} width={n.w} height={18} rx={3} fill={n.kind === 'flow' ? C.flowHeader : n.kind === 'weapon' ? C.amberDim : C.valueHeader} />
					<text x={n.x + 6} y={n.y + 12} fill={C.ivory} fontFamily={MONO} fontSize={7} letterSpacing={1.1}>{n.kind.toUpperCase()}</text>
					<text x={n.x + n.w - 6} y={n.y + 12} textAnchor="end" fill="var(--osd-accent)" fontFamily={MONO} fontSize={7}>{n.cost}</text>
					<text x={n.x + 7} y={n.y + 38} fill={C.ivory} fontFamily={DISPLAY} fontSize={15} fontWeight={600}>{n.title}</text>
					<circle cx={n.x} cy={n.y + n.h / 2} r={3} fill={C.ground} stroke={C.ivory} strokeWidth={1.4} />
					<circle cx={n.x + n.w} cy={n.y + n.h / 2} r={3} fill={C.ground} stroke={C.ivory} strokeWidth={1.4} />
				</g>
			))}
			<text x={8} y={184} fill={C.muted} fontFamily={MONO} fontSize={7}>{mode === 'canvas' ? 'ports · energy · weapon input · selection' : mode === 'inspector' ? 'ports · compact details' : 'the fire node at board size'}</text>
		</svg>
	);
}

const EXERCISES = [
	['ports', 'input and output handles at every size'],
	['energy', 'the per-node cost stays legible'],
	['weapon', 'the weapon input reads as a port, not a field'],
	['capture', 'the live node shows its captured cone'],
	['detail', 'hover and select fit the crop'],
	['zoom', 'the canvas keeps pan and fit'],
] as const;

const CanvasShowcase: Page = () => (
	<div style={base}>
		<Head
			kicker="09 · dev showcase · canvas"
			title="the canvas showcase"
			lede="A read-only gallery of the editor core at the sizes the product uses: board strip, inspector, full canvas. No arena, no editing, no server."
		/>
		<Spread
			frame={
				<Frame tag="SHOWCASE 02 — CANVAS · DEV ONLY">
					<div style={{ height: '100%', boxSizing: 'border-box', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
						<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '6px 12px', display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 10, color: C.muted }}>
							<span>one program · three crops</span>
							<span>read-only</span>
							<span style={{ color: 'var(--osd-accent)' }}>no arena · no write path</span>
						</div>
						<div style={{ display: 'grid', gridTemplateColumns: '190px 320px 1fr', gap: 8, flex: 1, minHeight: 0 }}>
							{(['strip', 'inspector', 'canvas'] as Mode[]).map((mode) => (
								<div key={mode} style={{ border: `1px solid ${C.ring}`, background: C.node, padding: 8, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
									<div style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.08em', color: 'var(--osd-accent)', marginBottom: 5 }}>{LABELS[mode]}</div>
									<div style={{ flex: 1, minHeight: 0 }}>
										<MiniProgram mode={mode} />
									</div>
								</div>
							))}
						</div>
						<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '8px 12px' }}>
							<div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
								<span style={{ ...labelStyle, fontSize: 9 }}>what it exercises</span>
								<Claim kind="proposed" />
							</div>
							<div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 9, marginTop: 5 }}>
								{EXERCISES.map(([name, note]) => (
									<div key={name} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 4 }}>
										<div style={{ fontFamily: MONO, fontSize: 10, color: C.ivory }}>{name}</div>
										<div style={{ ...monoStyle, fontSize: 8.5, color: C.muted, marginTop: 2 }}>{note}</div>
									</div>
								))}
							</div>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="screen" cite="harness-td/014 D6; AGENTS.md § Webapp">
				<Claim kind="proposed" />
				The canvas showcase replaces the editor playground as the target. It mounts the editor core
				read-only at three crops. It never mounts an arena.
			</Margin>
			<Margin kind="rule" cite="harness-td/014 D6">
				<Claim kind="proposed" />
				The product inspector and the showcase import the same canvas. The showcase's job is to make
				the lib real and to keep the crops honest.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default CanvasShowcase;
