import type { Page } from '@open-slide/core';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Table, { type Col } from '../components/Table';
import { C, MONO, base, monoStyle } from '../theme';

// The curated summary: one row per schema type — its field count and the
// key constraints. Not an auto-dump of the schemas; the counts come from
// data/schema, hand-summarised. The schema owns required fields, enums and
// shapes; the constructor owns the cross-file arithmetic the schema cannot
// express.
const LEFT_ROWS: Array<[string, string, string]> = [
	['enemy', '11/12', 'id unique · glyph in the four-symbol vocabulary · tags in the tag enum · hp / speed / leak / bounty positive · hitbox path · shieldArcDeg optional (the front arc)'],
	['squad', '7/7', 'id unique · profile in the profile enum · read free text · ctor: cost ≥ member points (the premium is the difference) · ctor: members resolve to enemy ids'],
	['squad member', '4/4', 'enemy id · x / y walk-in · delay in seconds after the slot opens (the constructor rounds to whole ticks)'],
	['weapon', '9/9', 'family is the key a weapon.* descriptor node resolves (one weapon per family; the id names the record) · family and shape in the enums · energy > 0 · leadBehavior + leadFactor (the intercept speed) · unlock names the tech node'],
	['tech node', '7/8', 'id unique · optional ladder: tier t costs cost × growth^(t−1), bound caps the tiers · ctor: prerequisites resolve · ctor: tier > every prerequisite tier (acyclic) · ctor: cost 0 marks the owned starting kit'],
	['effect', 'oneOf 4', 'raiseEnergyCap / raiseModuleCap carry an amount · unlockWeapon / unlockNode carry a reference · every reference must resolve · per-arm additionalProperties: false'],
	['wave point', '4/4', 'wave, budget, slots, pointsPerSlot present and positive · ctor: budget == slots × pointsPerSlot · ctor: anchors monotonic, wave 1 anchors the ladder'],
];

const RIGHT_ROWS: Array<[string, string, string]> = [
	['waves', '2/2', 'cooldownTicks ≥ 1 — a spent slot refills X ticks later · anchors monotonic · past the last anchor the budget grows +12 per wave and slots track it through the last anchor’s points per slot'],
	['economy', '8/8', 'walletStart · placementBase × exponent^n · the move rule as fields: moveBase + ⌊(wave−1)/moveDivisor⌋ · payoutRule and waveBuyRule as the GDD writes them'],
	['node def', '6/7', 'key unique · group flow | value · flow pays ticks, value stays free · unlock references a tech id · energy > 0'],
	['pin def', '4/4', 'dir in | out · kind exec | number | bool | weapon | any · literal inputs also accept a literal value'],
	['field def', '3/3', 'kind number | bool | enum | str | strList · enum values bind to the def\'s options'],
	['program', '3/3', 'nodes + edges + version · typeKeys resolve in the catalogue · edge endpoints resolve in the node list'],
	['scorecard', '2/2', 'situations resolve to squad ids · programs named and unique · the matrix outcomes stay in the stdb harness'],
	['manifest', '3/3', 'version · energyCapBase · moduleCapBase — the bases the tree raises sum onto'],
];

const cols: Col[] = [
	{ key: 'type', label: 'type', width: 1.1 },
	{ key: 'fields', label: 'required/props', width: 0.62, align: 'center' },
	{ key: 'constraints', label: 'shapes the schema pins · ctor: cross-file arithmetic the constructor owns', width: 3.2 },
];

const Schema: Page = () => (
	<div style={base}>
		<Head
			kicker="02 · the schema"
			title="one row per type"
			lede="data/schema in review: one hand-written draft 2020-12 schema per file plus _defs. The schema is the shape authority — on a disagreement the schema wins. The decks and the client read data/game directly."
		/>
		<div style={{ display: 'flex', gap: 34, marginTop: 24, flex: 1, minHeight: 0 }}>
			<div style={{ flex: 1, minWidth: 0 }}>
				<Frame tag="SCHEMA 02 — RECORDS">
					<div style={{ padding: '14px 20px' }}>
						<Table cols={cols} rows={LEFT_ROWS} compact label="the roster and its money" />
					</div>
				</Frame>
			</div>
			<div style={{ flex: 1, minWidth: 0 }}>
				<Frame tag="SCHEMA 02 — LANGUAGE AND LADDER">
					<div style={{ padding: '14px 20px' }}>
						<Table cols={cols} rows={RIGHT_ROWS} compact label="the catalogue, the graph, the roster" />
					</div>
				</Frame>
			</div>
		</div>
		<div
			style={{
				display: 'flex',
				justifyContent: 'space-between',
				gap: 20,
				marginTop: 14,
				fontFamily: MONO,
				fontSize: 12,
				color: C.muted,
			}}
		>
			<span>
				$id https://harness-td.hikayatlabs.dev/schema/ · draft 2020-12 · registered by $id in both validators · deny_unknown_fields at the parse; the Effect’s per-arm additionalProperties: false owns the shape the tag cannot express
			</span>
			<span style={{ ...monoStyle, fontSize: 12 }}>
				source: data/schema/*.schema.json · hand-written · the constructor owns the cross-file arithmetic
			</span>
		</div>
		<Footer />
	</div>
);

export default Schema;
