import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import { Glyph, type EnemyKind } from '../components/Pie';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, monoStyle } from '../theme';

const SYMBOLS: Array<{
	kind: EnemyKind;
	name: string;
	leak: string;
	points: string;
	hitbox: string;
	note: string;
	hp: number;
}> = [
	{ kind: 'triangle', name: 'chaser', leak: '−5', points: '2 pt', hitbox: 'M0 -19 L18 14 L-18 14 Z', note: 'quick, thin · the first read', hp: 0.62 },
	{ kind: 'fork', name: 'swarm', leak: '−3', points: '1 pt', hitbox: 'M-15 -19 L15 -19 L15 8 L-15 8 Z', note: 'many cheap bodies · formation threat', hp: 0.8 },
	{ kind: 'hexagon', name: 'tank', leak: '−10', points: '6 pt', hitbox: 'M0 -22 L19 -11 L19 11 L0 22 L-19 11 L-19 -11 Z', note: 'wide hull · splash catches it', hp: 0.45 },
	{ kind: 'ring', name: 'shield', leak: '−15', points: '8 pt', hitbox: 'M-21 3 A 21 21 0 0 1 21 3 L21 15 L-21 15 Z', note: 'authored front arc · beams resist', hp: 1 },
];

const Panel = ({ s }: { s: (typeof SYMBOLS)[number] }) => (
	<div style={{ border: `1px solid ${C.ring}`, borderRadius: 'var(--osd-radius)', background: C.surface, padding: 18, display: 'flex', gap: 20, alignItems: 'center' }}>
		<svg viewBox="-35 -35 70 70" style={{ width: 160, height: 160, flexShrink: 0 }} aria-hidden>
			<circle cx={0} cy={0} r={28} fill="none" stroke={C.ring} strokeDasharray="3 4" />
			<Glyph kind={s.kind} hp={s.hp} />
			<path d={s.hitbox} fill="none" stroke={C.amberDeep} strokeWidth={1.4} strokeDasharray="3 4" />
			<circle cx={0} cy={0} r={2.5} fill={C.muted} />
		</svg>
		<div style={{ minWidth: 0 }}>
			<div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
				<Claim kind="proposed" />
				<span style={{ fontFamily: DISPLAY, fontSize: 34, fontWeight: 600 }}>{s.name}</span>
				<span style={{ fontFamily: MONO, fontSize: 13, color: 'var(--osd-accent)', marginLeft: 'auto' }}>{s.points}</span>
			</div>
			<div style={{ fontFamily: MONO, fontSize: 28, color: 'var(--osd-accent)', marginTop: 9 }}>{s.leak}</div>
			<div style={{ ...monoStyle, fontSize: 13, color: C.muted, marginTop: 7 }}>{s.note}</div>
			<div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 8, borderTop: `1px solid ${C.ring}`, paddingTop: 6 }}>
				the dashed outline is the authored hitbox
			</div>
		</div>
	</div>
);

const Symbols: Page = () => (
	<div style={base}>
		<Head
			kicker="03 · the symbols"
			title="four first records"
			lede="One shape per enemy record, plus its authored hitbox. The symbol is the skin; the hitbox is the rule. New enemies arrive as new records, not new drawings."
		/>
		<Spread
			frame={
				<Frame tag="LANGUAGE 03 — ENEMY RECORDS">
					<div style={{ height: '100%', boxSizing: 'border-box', padding: 20, display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: 16 }}>
						{SYMBOLS.map((s) => (
							<Panel key={s.name} s={s} />
						))}
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/014 D2; harness-td/019 R31">
				<Claim kind="proposed" />
				The enemy is a record: glyph, hitbox, stats, point cost, tags. The sim and the renderer read
				the same outline. The shield’s front arc is the first tactical hitbox.
			</Margin>
			<Margin kind="skin" cite="harness-td-pie · this spread">
				<Claim kind="proposed" />
				The shape vocabulary stays: triangle, fork, hexagon, ring. The dashed amber outline is new and
				marks the authored collision shape.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Symbols;
