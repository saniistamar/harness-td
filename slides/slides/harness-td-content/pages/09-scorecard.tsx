import type { Page } from '@open-slide/core';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Table, { type Col } from '../components/Table';
import { content } from '../../data';
import { C, MONO, base, labelStyle, monoStyle } from '../theme';

type Program = (typeof content.scorecard.programs)[number]['program'];

const defBy = new Map(content.nodes.map((n) => [n.key, n]));
// Descriptor nodes resolve weapon records by family — weapon.<family> is
// the wire key, so the record lookup must key on family, not id.
const weaponByFamily = new Map(content.weapons.map((w) => [w.family, w]));
const squadBy = new Map(content.squads.map((s) => [s.id, s]));

// The data's draw model: catalogue energy of every node, plus each
// weapon record wired in over an edge from a weapon.* descriptor into a
// flow.fire / value.lead — wired weapons draw whether or not their branch
// runs.
const wired = (program: Program): string[] => {
	const typeOf = new Map(program.nodes.map((n) => [n.id, n.typeKey]));
	const keys = new Set<string>();
	for (const edge of program.edges) {
		const from = typeOf.get(edge.from);
		const to = typeOf.get(edge.to);
		if (!from?.startsWith('weapon.')) continue;
		if (to !== 'flow.fire' && to !== 'value.lead') continue;
		keys.add(from.slice('weapon.'.length));
	}
	return [...keys];
};

// The boot kit owns the cost-0 cap raises: energy base 18 + the kit's +2.
const bootCap =
	content.energyCapBase +
	content.techTree.filter((t) => t.cost === 0 && t.effect.kind === 'raiseEnergyCap').reduce((sum, t) => sum + (t.effect.amount ?? 0), 0);

const draw = (program: Program): number =>
	program.nodes.reduce((sum, n) => sum + (defBy.get(n.typeKey)?.energy ?? 0), 0) +
	wired(program).reduce((sum, family) => sum + (weaponByFamily.get(family)?.energy ?? 0), 0);

const situationCols: Col[] = [
	{ key: 'situation', label: 'situation', width: 0.9 },
	{ key: 'cost', label: 'cost', width: 0.4, align: 'center' },
	{ key: 'profile', label: 'profile tags', width: 1.0 },
	{ key: 'read', label: 'what it punishes', width: 1.9 },
];

const programCols: Col[] = [
	{ key: 'name', label: 'program', width: 0.7 },
	{ key: 'nodes', label: 'nodes', width: 0.45, align: 'center' },
	{ key: 'edges', label: 'edges', width: 0.45, align: 'center' },
	{ key: 'wired', label: 'wired', width: 0.8 },
	{ key: 'draw', label: 'draw', width: 0.4, align: 'center' },
	{ key: 'head', label: 'headroom', width: 0.55, align: 'center' },
];

const Scorecard: Page = () => (
	<div style={base}>
		<Head
			kicker="09 · the scorecard"
			title="eight situations, six programs"
			lede="The roster is data; the outcomes are the harness's to measure. What the data pins here: the squad each situation resolves to, and what each reference program draws."
		/>
		<div style={{ display: 'flex', gap: 34, marginTop: 24, flex: 1, minHeight: 0 }}>
			<div style={{ flex: 1, minWidth: 0 }}>
				<Frame tag="ARTIFACT 09 — THE ROSTER">
					<div style={{ padding: '16px 20px' }}>
						<Table
							cols={situationCols}
							rows={content.scorecard.situations.map((id) => {
								const s = squadBy.get(id);
								return [id, s?.cost ?? '—', s?.profile.join(' · ') ?? '—', s?.read ?? '—'];
							})}
						/>
						<div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 14 }}>
							each situation resolves to a squad id — the gate refuses any roster entry without a
							catalogue squad behind it
						</div>
					</div>
				</Frame>
			</div>
			<div style={{ flex: 1, minWidth: 0 }}>
				<Frame tag="ARTIFACT 09 — THE REFERENCE PROGRAMS">
					<div style={{ padding: '16px 20px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
						<Table
							cols={programCols}
							rows={content.scorecard.programs.map((p) => {
								const d = draw(p.program);
								return [
									p.name + (p.implemented ? '' : ' · design'),
									p.program.nodes.length,
									p.program.edges.length,
									wired(p.program).join(' · ') || '—',
									d,
									bootCap - d,
								];
							})}
						/>
						<div style={{ ...labelStyle, marginTop: 16 }}>draw against the boot kit's cap · {bootCap} (base {content.energyCapBase} + the kit's +2)</div>
						<div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 8 }}>
							{content.scorecard.programs.map((p) => {
								const d = draw(p.program);
								const tight = d >= bootCap - 1;
								return (
									<div key={p.name} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
										<span style={{ fontFamily: MONO, fontSize: 11, width: 60, color: C.ivory }}>{p.name}</span>
										<div style={{ flex: 1, height: 12, border: `1px solid ${C.ring}`, background: C.node, position: 'relative' }}>
											<div
												style={{
													position: 'absolute',
													inset: 1,
													width: `${(d / bootCap) * 100}%`,
													background: tight ? 'var(--osd-accent)' : C.amberDim,
												}}
											/>
										</div>
										<span style={{ fontFamily: MONO, fontSize: 11, color: tight ? 'var(--osd-accent)' : C.muted, width: 66, textAlign: 'right' }}>
											{d} / {bootCap}
										</span>
									</div>
								);
							})}
						</div>
						<div style={{ flex: 1 }} />
						<div style={{ ...monoStyle, fontSize: 12, color: C.muted }}>
							wired weapons draw whether or not their branch runs — the draw is the nodes plus the wired
							records (descriptor 1e + record): mixed pays for beam and shell at once, 20 of the boot kit's 20
						</div>
					</div>
				</Frame>
			</div>
		</div>
		<div style={{ ...monoStyle, fontSize: 11.5, color: C.muted, marginTop: 14, borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
			the data carries the roster and the programs — not the outcomes. The matrix outcomes are bounds measured by the
			harness; this report derives the roster and the draws, never the results.
		</div>
		<Footer />
	</div>
);

export default Scorecard;
