import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Table, { type Col } from '../components/Table';
import { content } from '../../data';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle, plateStyle } from '../theme';

// The JSON-inferred effect shape carries `amount` as optional; the artifact
// guarantees it on the two raise kinds. One guarded accessor keeps that
// quirk in one place.
const amountOf = (e: (typeof content.techTree)[number]['effect']): number => {
	if (e.kind !== 'raiseEnergyCap' && e.kind !== 'raiseModuleCap') return 0;
	return 'amount' in e && typeof e.amount === 'number' ? e.amount : 0;
};

const effectText = (e: (typeof content.techTree)[number]['effect']): string => {
	if (e.kind === 'raiseEnergyCap') return `energy cap +${amountOf(e)}`;
	if (e.kind === 'raiseModuleCap') return `module cap +${amountOf(e)}`;
	if (e.kind === 'unlockWeapon') return `unlock ${e.weapon}`;
	return `unlock ${e.node}`;
};

const ORDER = ['energy', 'modules', 'weapons', 'utility'] as const;
const sorted = [...content.techTree].sort(
	(a, b) => ORDER.indexOf(a.branch as (typeof ORDER)[number]) - ORDER.indexOf(b.branch as (typeof ORDER)[number]) || a.tier - b.tier,
);

const purchasable = content.techTree.filter((t) => t.cost > 0).sort((a, b) => a.cost - b.cost);
const totalCost = purchasable.reduce((sum, t) => sum + t.cost, 0);
const caps: number[] = [content.energyCapBase];
let cap = content.energyCapBase;
for (const t of content.techTree.filter((t) => t.effect.kind === 'raiseEnergyCap').sort((a, b) => a.tier - b.tier)) {
	cap += amountOf(t.effect);
	caps.push(cap);
}

const cols: Col[] = [
	{ key: 'branch', label: 'branch', width: 0.7 },
	{ key: 'id', label: 'id', width: 0.8 },
	{ key: 'tier', label: 'tier', width: 0.4, align: 'center' },
	{ key: 'cost', label: 'cost', width: 0.5, align: 'center' },
	{ key: 'effect', label: 'effect', width: 1.1 },
	{ key: 'requires', label: 'requires', width: 0.7 },
];

const TechTree: Page = () => (
	<div style={base}>
		<Head
			kicker="06 · the tech tree"
			title={`${content.techTree.length} nodes, four branches`}
			lede="Cost 0 marks the owned starting kit — authored, unpurchasable. Every purchasable node is a credits sink; the raises and unlocks are the run's depth ladder."
		/>
		<div style={{ display: 'flex', gap: 34, marginTop: 24, flex: 1, minHeight: 0 }}>
			<div style={{ flex: 1, minWidth: 0 }}>
				<Frame tag="ARTIFACT 06 — THE TREE">
					<div style={{ padding: '14px 20px' }}>
						{ORDER.map((branch, bi) => (
							<div key={branch} style={{ marginTop: bi === 0 ? 0 : 14 }}>
								<Table
									cols={cols}
									label={branch}
									compact
									rows={sorted
										.filter((t) => t.branch === branch)
										.map((t) => [
											t.branch,
											t.id,
											t.tier,
											t.cost === 0 ? <span style={{ color: C.muted }}>0 · owned</span> : t.cost,
											effectText(t.effect),
											t.prerequisites.length > 0 ? t.prerequisites.join(' · ') : <span style={{ color: C.muted }}>—</span>,
										])}
								/>
							</div>
						))}
					</div>
				</Frame>
			</div>
			<div style={{ width: 400, display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
				<div style={{ ...plateStyle, padding: 16 }}>
					<div style={labelStyle}>the energy ladder</div>
					<div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 12 }}>
						{caps.map((value, i) => (
							<span key={value} style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
								{i > 0 ? <span style={{ fontFamily: MONO, fontSize: 16, color: C.muted }}>→</span> : null}
								<span style={{ fontFamily: DISPLAY, fontSize: 34, fontWeight: 700, color: i === 0 ? C.ivory : 'var(--osd-accent)' }}>{value}</span>
							</span>
						))}
					</div>
					<div style={{ ...monoStyle, fontSize: 11.5, color: C.muted, marginTop: 10 }}>
						base {content.energyCapBase} · the starting kit owns +2 → boot 20 · the raises sum on purchase: +4 → +6
					</div>
				</div>
				<div style={{ ...plateStyle, padding: 16 }}>
					<div style={labelStyle}>the purchasable set</div>
					<div style={{ fontFamily: DISPLAY, fontSize: 44, fontWeight: 700, marginTop: 8, color: 'var(--osd-accent)' }}>
						{purchasable.length} nodes · {totalCost} credits
					</div>
					<div style={{ ...monoStyle, fontSize: 11.5, color: C.muted, marginTop: 8, lineHeight: 1.5 }}>
						{content.techTree.length - purchasable.length} of {content.techTree.length} cost 0 — the starting kit owns both base
						weapons, the wave cone, energy I, modules I, target modes and decide
					</div>
				</div>
				<div style={{ ...plateStyle, padding: 16, flex: 1 }}>
					<div style={labelStyle}>cheapest entry</div>
					<div style={{ ...monoStyle, fontSize: 12.5, color: C.muted, marginTop: 10, lineHeight: 1.5 }}>
						<Claim kind="settled" />
						the first purchasable node costs <span style={{ color: 'var(--osd-accent)' }}>{purchasable[0]?.cost}</span> (
						{purchasable[0]?.label}) — the gate pins modeled income through wave 5 against exactly this number
					</div>
				</div>
			</div>
		</div>
		<Footer />
	</div>
);

export default TechTree;
