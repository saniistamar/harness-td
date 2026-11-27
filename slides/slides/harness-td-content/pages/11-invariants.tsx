import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import content from '../../../content/content.json';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle, plateStyle, proseStyle } from '../theme';

const INVARIANTS: Array<[string, string]> = [
	['the counts are pinned', '4 enemies · 8 squads · 4 weapons · 16 tech nodes · 5 wave anchors · 34 node defs · 8 situations · 6 programs · version 1 · cap base 18 · module cap base 4 · wallet 30'],
	['identity is unique', 'enemy, squad, weapon and tech ids, wave numbers, node keys and program names never repeat; pins and fields are unique inside each def'],
	['enums round-trip', 'glyphs and tags parse as the kernel variants, spelled exactly — the artifact strings and the Rust enums are one vocabulary'],
	['every reference resolves', 'members → enemies · situations → squads · prerequisites → tech · effects → weapons and node defs · unlocks → tech · typeKeys → catalogue · edges → node ids'],
	['the tree is acyclic', 'every node\'s tier exceeds each prerequisite\'s tier — no cycles can hide in the graph'],
	['the wave identity holds', 'budget == slots × pointsPerSlot at every anchor · anchors strictly increase · wave 1 anchors the ladder · w8 is 84 over 5'],
	['every wave is feasible', 'each budget covers its slots at the 6-point cheapest squad; every squad is affordable at some anchor under the pooled buy rule — a catalog that cannot fill the lane is invalid'],
	['the energy discipline', 'every weapon and node draws > 0 · flow pays ticks (dynamic cost: exactly start, wait, move; rotate pinned at 6) · value stays free'],
	['the option lists bind', 'fire and lead: bolt · shell · beam · target: nearest · strongest · advanced · target_tag: the seven tag variants · decide.choice synthesizes one exec out per option at compile · value.if branches are polymorphic in the 016 target'],
	['the catalog canary', 'the editor test pins the exact 014 additions (value.if, value.target_tag); no stdb test asserts executor arms yet — the first implementation lands the canary'],
	['the economy is computable', 'bounty brackets track value × (1 + ⌊(w−1)/2⌋) through w12 · modeled income through wave 5 covers the first tier · the cap ladder builds 18 → 20 → 24 → 30'],
	['the copies are identical', 'generate writes six files across four destinations; cargo asserts each on-disk artifact and schema byte-identical — drift is a test failure, not a review note'],
];

const Invariants: Page = () => (
	<div style={base}>
		<Head
			kicker="11 · invariants"
			title="what the gate pins"
			lede="htd-kernel's validation gate, in review form: the assertions that must hold before the decks, the client and the module may trust the artifact."
		/>
		<div style={{ display: 'flex', gap: 34, marginTop: 24, flex: 1, minHeight: 0 }}>
			<div style={{ flex: 1.25, minWidth: 0 }}>
				<Frame tag="GATE 11 — CONTENT INVARIANTS">
					<div style={{ padding: '12px 20px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
						{INVARIANTS.map(([claim, body], i) => (
							<div
								key={claim}
								style={{
									display: 'grid',
									gridTemplateColumns: '26px 218px 1fr',
									gap: 10,
									alignItems: 'baseline',
									padding: '5px 0',
									borderTop: i === 0 ? undefined : `1px solid ${C.ringFaint}`,
								}}
							>
								<span style={{ fontFamily: MONO, fontSize: 11, color: C.muted }}>{String(i + 1).padStart(2, '0')}</span>
								<span style={{ fontFamily: DISPLAY, fontSize: 17, fontWeight: 600 }}>{claim}</span>
								<span style={{ fontFamily: MONO, fontSize: 11, lineHeight: 1.4, color: C.muted }}>{body}</span>
							</div>
						))}
					</div>
				</Frame>
			</div>
			<div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
				<div style={{ ...plateStyle, padding: 16, borderColor: 'var(--osd-accent)' }}>
					<div style={labelStyle}>the cap enforcement gap</div>
					<p style={{ ...proseStyle, fontSize: 16, margin: '8px 0 0', lineHeight: 1.45 }}>
						<Claim kind="question" />
						The gate prices the six reference programs against the base cap only — the dearest draw is mixed at 17 of{' '}
						{content.energyCapBase}. The raised caps are data; nothing in the artifact tests a program against a raised cap,
						and load-time enforcement is the stdb's refusal surface, still a 014 target. A program the artifact blesses can
						still be refused at a real load.
					</p>
				</div>
				<div style={{ ...plateStyle, padding: 16, flex: 1 }}>
					<div style={labelStyle}>the snapshot relationship</div>
					<p style={{ ...proseStyle, fontSize: 16, margin: '8px 0 0', lineHeight: 1.45 }}>
						<Claim kind="settled" />
					The kernel is the design authority. generate writes six files across four destinations: the kernel dist and
					schemas, <span style={{ fontFamily: MONO, fontSize: 14 }}>slides/content/</span> for the decks,{' '}
					<span style={{ fontFamily: MONO, fontSize: 14 }}>htd-web/src/</span> for the client. The stdb derives exactly{' '}
					<span style={{ fontFamily: MONO, fontSize: 14 }}>PROJECTILES</span> and{' '}
					<span style={{ fontFamily: MONO, fontSize: 14 }}>TARGET_MODES</span>; the enemy stats and the node catalog data
					are the recorded cutover. The editor test pins the artifact; no runtime mismatch check exists yet.
					</p>
					<div style={{ ...monoStyle, fontSize: 11.5, color: C.muted, marginTop: 10 }}>
						this deck imports slides/content/content.json directly — it cannot drift from the copy the gate asserts
					</div>
				</div>
			</div>
		</div>
		<Footer />
	</div>
);

export default Invariants;
