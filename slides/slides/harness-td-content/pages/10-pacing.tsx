import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import content from '../../../content/content.json';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle, plateStyle, proseStyle } from '../theme';

// ---- the kernel's income model, verbatim in spirit from tests/content.rs ----
// Every slot buys the point-cheapest squad, all bodies die, kills pay
// bounty × the wave multiplier; budget and slots interpolate linearly
// between the authored anchors, slots rounding down.

const anchors = [...content.waves].sort((a, b) => a.wave - b.wave);
const enemyBy = new Map(content.enemies.map((e) => [e.id, e]));
const cheapest = [...content.squads].sort((a, b) => a.cost - b.cost)[0];
const bodies = cheapest.members.length;
const perKill = cheapest.members.reduce((sum, m) => sum + (enemyBy.get(m.enemy)?.bounty ?? 0), 0);
const multiplier = (wave: number): number => content.economy.bountyCurve.filter((b) => b.fromWave <= wave).at(-1)?.multiplier ?? 1;

const anchorAt = (wave: number): { budget: number; slots: number } => {
	const lower = [...anchors].reverse().find((a) => a.wave <= wave) ?? anchors[0];
	const upper = anchors.find((a) => a.wave >= wave) ?? anchors[anchors.length - 1];
	if (lower.wave === upper.wave) return { budget: lower.budget, slots: lower.slots };
	const t = (wave - lower.wave) / (upper.wave - lower.wave);
	return { budget: lower.budget + t * (upper.budget - lower.budget), slots: lower.slots + t * (upper.slots - lower.slots) };
};

const LAST_WAVE = 10;
const purchasable = content.techTree.filter((t) => t.cost > 0).map((t) => t.cost).sort((a, b) => a - b);
const totalTree = purchasable.reduce((sum, c) => sum + c, 0);

const income: number[] = [];
const spend: number[] = [];
let noBuy = content.economy.walletStart;
let greedy = content.economy.walletStart;
let spentTotal = 0;
let next = 0;
let treeComplete = 0;
let firstTier = 0;
for (let wave = 1; wave <= LAST_WAVE; wave++) {
	const { budget, slots } = anchorAt(wave);
	const bought = Math.min(Math.floor(slots), Math.floor(budget / cheapest.cost));
	const gain = bought * perKill * multiplier(wave);
	noBuy += gain;
	greedy += gain;
	income.push(noBuy);
	while (next < purchasable.length && greedy >= purchasable[next]) {
		greedy -= purchasable[next];
		spentTotal += purchasable[next];
		next++;
	}
	if (firstTier === 0 && next > 0) firstTier = wave;
	if (treeComplete === 0 && next === purchasable.length) treeComplete = wave;
	spend.push(spentTotal);
}

// ---- the charts ----

const X0 = 74;
const X1 = 1548;
const Y0 = 18;
const Y1 = 272;
const Y_MAX = 5000;
const x = (wave: number): number => X0 + ((wave - 1) / (LAST_WAVE - 1)) * (X1 - X0);
const y = (v: number): number => Y1 - (v / Y_MAX) * (Y1 - Y0);

const stepPath = (values: number[]): string => {
	let d = `M${x(1)} ${y(0)}`;
	values.forEach((v, i) => {
		d += ` L${x(i + 1)} ${y(i === 0 ? 0 : values[i - 1])} L${x(i + 1)} ${y(v)}`;
	});
	return d;
};

const GRID = [1250, 2500, 3750, 5000];

const Pacing: Page = () => (
	<div style={base}>
		<Head
			kicker="10 · pacing"
			title="income against the tree"
			lede={`The lanes set the workload; the chart asks whether the wallet clears it. Cumulative income (no purchases) against the greedy buy of every purchasable node — ${totalTree} credits of tree in total.`}
		/>
		<div style={{ display: 'flex', gap: 34, marginTop: 24, flex: 1, minHeight: 0 }}>
			<div style={{ flex: 1, minWidth: 0 }}>
				<Frame tag="ARTIFACT 10 — THE LADDER AND THE WALLET">
					<div style={{ padding: '16px 22px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
						<div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
							{anchors.map((a) => (
								<div key={a.wave} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
									<span style={{ fontFamily: DISPLAY, fontSize: 17, fontWeight: 600, width: 46 }}>w{a.wave}</span>
									<span style={{ fontFamily: MONO, fontSize: 10.5, color: C.muted, width: 118 }}>
										{a.budget} pts · {a.slots} slots
									</span>
									<div style={{ display: 'flex', gap: 4, flex: 1 }}>
										{Array.from({ length: a.slots }, (_, i) => (
											<span
												key={i}
												style={{
													flex: 1,
													height: 15,
													border: `1px solid ${C.ring}`,
													borderRadius: 2,
													background: C.node,
													fontFamily: MONO,
													fontSize: 8.5,
													color: C.muted,
													textAlign: 'center',
													lineHeight: '13px',
												}}
											>
												{a.pointsPerSlot}
											</span>
										))}
									</div>
								</div>
							))}
						</div>
						<svg viewBox="0 0 1600 300" style={{ width: '100%', flex: 1, minHeight: 0, marginTop: 12, display: 'block' }} aria-hidden>
							{GRID.map((v) => (
								<g key={v}>
									<line x1={X0} x2={X1} y1={y(v)} y2={y(v)} stroke={C.ringFaint} strokeWidth={1} />
									<text x={X0 - 6} y={y(v) + 3.5} textAnchor="end" fill={C.muted} fontFamily={MONO} fontSize={10}>
										{v >= 1000 ? `${v / 1000}k` : v}
									</text>
								</g>
							))}
							<line x1={X0} x2={X1} y1={y(0)} y2={y(0)} stroke={C.ring} strokeWidth={1} />
							{anchors.map((a) => (
								<text key={a.wave} x={x(a.wave)} y={y(0) + 16} textAnchor="middle" fill={C.muted} fontFamily={MONO} fontSize={10}>
									w{a.wave}
								</text>
							))}
							<path d={stepPath(income)} fill="none" stroke="var(--osd-accent)" strokeWidth={2.5} />
							<path d={stepPath(spend)} fill="none" stroke={C.sage} strokeWidth={2} strokeDasharray="7 4" />
							<circle cx={x(firstTier)} cy={y(purchasable[0])} r={3.5} fill={C.sage} />
							<text x={x(firstTier) + 10} y={y(purchasable[0]) - 8} fill={C.sage} fontFamily={MONO} fontSize={11}>
								first tier · {purchasable[0]}
							</text>
							{treeComplete > 0 ? (
								<>
									<circle cx={x(treeComplete)} cy={y(totalTree)} r={3.5} fill={C.sage} />
									<text x={x(treeComplete) - 10} y={y(totalTree) - 10} textAnchor="end" fill={C.sage} fontFamily={MONO} fontSize={11}>
										tree complete · w{treeComplete}
									</text>
								</>
							) : (
								<text x={X1} y={y(totalTree) - 10} textAnchor="end" fill={C.sage} fontFamily={MONO} fontSize={11}>
									tree not complete by w10
								</text>
							)}
							<text x={X1} y={y(income[LAST_WAVE - 1]) - 8} textAnchor="end" fill="var(--osd-accent)" fontFamily={MONO} fontSize={12}>
								income {income[LAST_WAVE - 1].toLocaleString('en-US')}
							</text>
						</svg>
						<div style={{ ...monoStyle, fontSize: 11.5, color: C.muted, marginTop: 6 }}>
							<span style={{ color: 'var(--osd-accent)' }}>amber — cumulative income, nothing bought</span>
							<span style={{ margin: '0 10px', color: C.ring }}>|</span>
							<span style={{ color: C.sage }}>sage — cumulative tree spend, greedy buy in cost order</span>
							<span style={{ margin: '0 10px', color: C.ring }}>|</span>
							x marks are the authored anchors; between them the model interpolates
						</div>
					</div>
				</Frame>
			</div>
			<div style={{ width: 400, display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
				<div style={{ ...plateStyle, padding: 16 }}>
					<div style={labelStyle}>the model</div>
					<p style={{ ...proseStyle, fontSize: 16, margin: '8px 0 0', lineHeight: 1.45 }}>
						<Claim kind="settled" />every slot buys the {cheapest.cost}-point cheapest squad ({bodies} bodies, {perKill} credits a
						kill), all bodies die, the multiplier climbs every other wave. This is the kernel's pinned income model, recomputed
						from the artifact.
					</p>
				</div>
				<div style={{ ...plateStyle, padding: 16 }}>
					<div style={labelStyle}>what the shape says</div>
					<div style={{ ...monoStyle, fontSize: 12.5, color: C.muted, marginTop: 8, lineHeight: 1.6 }}>
						<Claim kind="proposed" />
						the first tier is affordable by wave {firstTier} · {treeComplete > 0 ? `the whole tree clears around wave ${treeComplete}` : 'the whole tree does not clear by wave 10'} · by the last
						anchor the unspent wallet holds {income[LAST_WAVE - 1] - totalTree >= 0 ? income[LAST_WAVE - 1] - totalTree : 0}{' '}
						credits of slack
					</div>
				</div>
				<div style={{ ...plateStyle, padding: 16, flex: 1 }}>
					<div style={labelStyle}>the honest caveat</div>
					<p style={{ ...proseStyle, fontSize: 16, margin: '8px 0 0', lineHeight: 1.45 }}>
						<Claim kind="question" />
						The model spends nothing on placements, moves or repairs, and always buys the cheapest squad. Real runs are
						slower than the amber line; the shape, not the date, is the review.
					</p>
				</div>
			</div>
		</div>
		<Footer />
	</div>
);

export default Pacing;
