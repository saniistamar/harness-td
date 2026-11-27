import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import { content } from '../../data';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle, plateStyle, proseStyle } from '../theme';

const INVARIANTS: Array<[string, string]> = [
	['the counts are pinned', `${content.enemies.length} enemies · ${content.squads.length} squads · ${content.weapons.length} weapons · ${content.techTree.length} tech nodes · ${content.waves.anchors.length} wave anchors · ${content.nodes.length} node defs · ${content.scorecard.situations.length} situations · ${content.scorecard.programs.length} programs · version ${content.version} · cap base ${content.energyCapBase} · module cap base ${content.moduleCapBase} · wallet ${content.economy.walletStart}`],
	['identity is unique', 'enemy, squad, weapon and tech ids, wave numbers, node keys and program names never repeat; pins and fields are unique inside each def'],
	['enums round-trip', 'glyphs, tags, profiles, families and shapes parse as the sim’s variants, spelled exactly — the data strings and the Rust types are one vocabulary'],
	['every reference resolves', 'members → enemies · situations → squads · prerequisites → tech · effects → weapons and node defs · unlocks → tech · typeKeys → catalogue · edges → node ids'],
	['the tree is acyclic', 'every node\'s tier exceeds each prerequisite\'s tier — no cycles can hide in the graph'],
	['the wave identity holds', `cooldownTicks ≥ 1 (authored ${content.waves.cooldownTicks}) · budget == slots × pointsPerSlot at every anchor · anchors strictly increase · wave 1 anchors the ladder · w5 is 60 over 5 · w8 is 84 over 5`],
	['every wave is feasible', `each budget covers its slots at the ${Math.min(...content.squads.map((s) => s.cost))}-point cheapest squad; every squad is affordable at some anchor — a catalog that cannot fill the lane is invalid · past the last anchor the cheapest squad stays within the last anchor’s points per slot, so the +12 extrapolation stays feasible`],
	['the energy discipline', 'every weapon and node draws > 0 · flow pays ticks (dynamic cost: exactly start, wait, move; rotate pinned at 6) · value stays free'],
	['the option lists bind', 'flow.fire and value.lead take a weapon pin — the four weapon.* descriptor nodes wire it · target: nearest · strongest · advanced · target_tag: the seven tag variants · decide.choice synthesizes one exec out per option · value.if branches are polymorphic'],
	['the yield is flat', `bounty == points / 2 on every record — swarm 0.5 · chaser 1 · tank 3 · shield 4 · the wave pool is budget / 2 and the paid counter survives a death restart · one ladder per cap kind: first tier priced, growth ≥ 2, the module ladder bounds at 4`],
	['the schema is the shape authority', 'one hand-written draft 2020-12 schema per file plus _defs · on a disagreement the schema wins and the type is fixed · deny_unknown_fields catches the rest · ajv validates in the web; jsonschema is a stdb dev-dependency'],
	['the editor vocabularies are tested', 'the editor’s enum vocabularies are tested against nodes.json and weapons.json; the decks import the same files through the reassembly module'],
];

const Invariants: Page = () => (
	<div style={base}>
		<Head
			kicker="11 · invariants"
			title="what the gates pin"
			lede="The data gates, in review form: the schemas own the shapes, the module’s constructor owns the cross-file arithmetic — the assertions that must hold before the decks, the client and the module may trust the data."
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
						The data prices the reference programs against the base cap only — the dearest draw is mixed at 17 of{' '}
						{content.energyCapBase}. Raised caps are data; the refusal surface is the module’s: E_MODULE_CAP gates
						placement against the live cap, E_ENERGY gates the load. A program the data blesses at the base cap can
						still be refused at a real load against a smaller live pool.
					</p>
				</div>
				<div style={{ ...plateStyle, padding: 16, flex: 1 }}>
					<div style={labelStyle}>the data home</div>
					<p style={{ ...proseStyle, fontSize: 16, margin: '8px 0 0', lineHeight: 1.45 }}>
						<Claim kind="settled" />
					<span style={{ fontFamily: MONO, fontSize: 14 }}>data/game</span> is the only source; the hand-written schemas under{' '}
					<span style={{ fontFamily: MONO, fontSize: 14 }}>data/schema</span> are the shape authority. The module parses the
					files directly — serde structs with deny_unknown_fields, one shared content value, the invariants inside the
					constructor. The old kernel, its generated schema and the six-copy sync are retired.
					</p>
					<div style={{ ...monoStyle, fontSize: 11.5, color: C.muted, marginTop: 10 }}>
						this deck imports data/game through the reassembly module — the records derive, but the pacing
						formula and the schema counts on these pages are hand-made; the gates assert the rest
					</div>
				</div>
			</div>
		</div>
		<Footer />
	</div>
);

export default Invariants;
