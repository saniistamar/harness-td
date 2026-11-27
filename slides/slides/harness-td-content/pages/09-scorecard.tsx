import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Table, { type Col } from '../components/Table';
import content from '../../../content/content.json';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

type Program = (typeof content.scorecard.programs)[number]['program'];

const defBy = new Map(content.nodes.map((n) => [n.key, n]));
const weaponBy = new Map(content.weapons.map((w) => [w.id, w]));
const squadBy = new Map(content.squads.map((s) => [s.id, s]));

// The kernel's draw model: catalogue energy of every node, plus each
// distinct weapon wired into a flow.fire / value.lead — wired weapons draw
// whether or not their branch runs.
const wired = (program: Program): string[] => {
	const keys = new Set<string>();
	for (const node of program.nodes) {
		if (node.typeKey !== 'flow.fire' && node.typeKey !== 'value.lead') continue;
		const fields: unknown = node.fields;
		if (typeof fields === 'object' && fields !== null && 'projectile' in fields) {
			const key = fields.projectile;
			if (typeof key === 'string') keys.add(key);
		}
	}
	return [...keys];
};

const draw = (program: Program): number =>
	program.nodes.reduce((sum, n) => sum + (defBy.get(n.typeKey)?.energy ?? 0), 0) +
	wired(program).reduce((sum, k) => sum + (weaponBy.get(k)?.energy ?? 0), 0);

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

const FOLDS: Array<[string, string]> = [
	['beam', 'folds to shield wall'],
	['bullet', 'folds to swarm line'],
	['wave', 'folds to tank column'],
	['grenade', 'folds to fast'],
	['mixed', 'holds most, pays for both branches'],
	['boot', 'leaks by design'],
];

const Scorecard: Page = () => (
	<div style={base}>
		<Head
			kicker="09 · the scorecard"
			title="eight situations, six programs"
			lede="The roster is data; the outcomes are the stdb harness's to measure. What the artifact pins here: who fights whom, and what each reference program draws."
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
							<Claim kind="settled" />each situation resolves to a squad id — the gate refuses any roster entry without a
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
									content.energyCapBase - d,
								];
							})}
						/>
						<div style={{ ...labelStyle, marginTop: 16 }}>draw against the pre-kit base · {content.energyCapBase}</div>
						<div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 8 }}>
							{content.scorecard.programs.map((p) => {
								const d = draw(p.program);
								const tight = d >= content.energyCapBase - 1;
								return (
									<div key={p.name} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
										<span style={{ fontFamily: MONO, fontSize: 11, width: 60, color: C.ivory }}>{p.name}</span>
										<div style={{ flex: 1, height: 12, border: `1px solid ${C.ring}`, background: C.node, position: 'relative' }}>
											<div
												style={{
													position: 'absolute',
													inset: 1,
													width: `${(d / content.energyCapBase) * 100}%`,
													background: tight ? 'var(--osd-accent)' : C.amberDim,
												}}
											/>
										</div>
										<span style={{ fontFamily: MONO, fontSize: 11, color: tight ? 'var(--osd-accent)' : C.muted, width: 66, textAlign: 'right' }}>
											{d} / {content.energyCapBase}
										</span>
									</div>
								);
							})}
						</div>
						<div style={{ flex: 1 }} />
						<div style={{ ...monoStyle, fontSize: 12, color: C.muted }}>
							<Claim kind="settled" />wired weapons draw whether or not their branch runs — mixed pays for beam and shell at once
						</div>
					</div>
				</Frame>
			</div>
		</div>
		<div
			style={{
				display: 'grid',
				gridTemplateColumns: 'repeat(6, 1fr)',
				gap: 10,
				marginTop: 14,
			}}
		>
			{FOLDS.map(([name, fold]) => (
				<div key={name} style={{ border: `1px solid ${C.ring}`, background: C.node, borderRadius: 'var(--osd-radius)', padding: '8px 12px' }}>
					<div style={{ fontFamily: DISPLAY, fontSize: 18, fontWeight: 600 }}>{name}</div>
					<div style={{ fontFamily: MONO, fontSize: 10.5, color: name === 'boot' || name === 'mixed' ? 'var(--osd-accent)' : C.danger, marginTop: 2 }}>{fold}</div>
				</div>
			))}
		</div>
		<div style={{ ...monoStyle, fontSize: 11.5, color: C.muted, marginTop: 8 }}>
			the pinned folds, from the scorecard contract in docs/architecture.md — bounds, not exact zeros; the matrix outcomes live in
			the stdb harness, not the artifact
		</div>
		<Footer />
	</div>
);

export default Scorecard;
