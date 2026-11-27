import type { ReactNode } from 'react';
import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Table, { type Col } from '../components/Table';
import content from '../../../content/content.json';
import { C, MONO, base, monoStyle } from '../theme';

type NodeDef = (typeof content.nodes)[number];

const flow = content.nodes.filter((n) => n.group === 'flow');
const value = content.nodes.filter((n) => n.group === 'value');
const value0 = value.slice(0, Math.ceil(value.length / 3));
const value1 = value.slice(Math.ceil(value.length / 3), Math.ceil((2 * value.length) / 3));
const value2 = value.slice(Math.ceil((2 * value.length) / 3));

// Pin signature shared by both tables: directions and the literal count.
const pinSig = (pins: NodeDef['pins']): string => {
	const ins = pins.filter((p) => p.dir === 'in').length;
	const outs = pins.filter((p) => p.dir === 'out').length;
	const lit = pins.filter((p) => p.literal).length;
	return `in ${ins} · out ${outs}${lit > 0 ? ` · lit ${lit}` : ''}`;
};

const fieldSig = (fields: NodeDef['fields']): string =>
	fields.length === 0
		? '—'
		: fields
				.map((f) =>
					f.kind === 'enum'
						? `${f.key}: ${f.options.length > 3 ? `${f.options.length} options` : f.options.join('/')}`
						: `${f.key}: ${f.kind}`,
				)
				.join(' · ');

const ticksCell = (n: NodeDef): string =>
	n.ticks === null ? (n.group === 'flow' ? 'dynamic' : 'free') : String(n.ticks);

const unlockCell = (n: NodeDef): ReactNode =>
	n.unlock === null ? <span style={{ color: C.muted }}>boot</span> : <span style={{ color: 'var(--osd-accent)' }}>{n.unlock}</span>;

const flowCols: Col[] = [
	{ key: 'key', label: 'key', width: 0.9 },
	{ key: 'ticks', label: 'ticks', width: 0.5, align: 'center' },
	{ key: 'energy', label: 'energy', width: 0.5, align: 'center' },
	{ key: 'pins', label: 'pins', width: 0.8 },
	{ key: 'fields', label: 'fields', width: 1.9 },
	{ key: 'unlock', label: 'unlock', width: 0.5, align: 'center' },
];

const valueCols: Col[] = [
	{ key: 'key', label: 'key', width: 1.0 },
	{ key: 'pins', label: 'pins', width: 0.8 },
	{ key: 'fields', label: 'fields', width: 1.5 },
	{ key: 'energy', label: 'energy', width: 0.45, align: 'center' },
	{ key: 'unlock', label: 'unlock', width: 0.5, align: 'center' },
];

const Nodes: Page = () => (
	<div style={base}>
		<Head
			kicker="08 · the node catalogue"
			title="thirty-four definitions"
			lede={`The program language in one review: ${flow.length} flow nodes execute and pay ticks; ${value.length} value nodes are pure functions and stay free. Every definition draws energy against the module's budget.`}
		/>
		<div style={{ marginTop: 24, flex: 1, minHeight: 0 }}>
			<Frame tag="ARTIFACT 08 — THE LANGUAGE CATALOGUE">
				<div style={{ padding: '14px 22px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
					<Table
						cols={flowCols}
						label="flow · executes · pays ticks"
						compact
						rows={flow.map((n) => [n.key, ticksCell(n), n.energy, pinSig(n.pins), fieldSig(n.fields), unlockCell(n)])}
					/>
					<div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 18, marginTop: 16 }}>
						<Table
							cols={valueCols}
							label="value · pure functions · no ticks · 1 of 3"
							compact
							rows={value0.map((n) => [n.key, pinSig(n.pins), fieldSig(n.fields), n.energy, unlockCell(n)])}
						/>
						<Table
							cols={valueCols}
							label="value · continued · 2 of 3"
							compact
							rows={value1.map((n) => [n.key, pinSig(n.pins), fieldSig(n.fields), n.energy, unlockCell(n)])}
						/>
						<Table
							cols={valueCols}
							label="value · continued · 3 of 3"
							compact
							rows={value2.map((n) => [n.key, pinSig(n.pins), fieldSig(n.fields), n.energy, unlockCell(n)])}
						/>
					</div>
					<div style={{ flex: 1 }} />
					<div style={{ ...monoStyle, fontSize: 11.5, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 8 }}>
						<Claim kind="settled" />
						dynamic flow cost is exactly flow.wait · flow.move (flow.start is 0); rotate keeps the sim's pinned 6-tick cost and the
						decide family pays 40 · the only 2-energy value node is value.if · lit = the input also accepts a literal, overridden
						when a wire lands
					</div>
				</div>
			</Frame>
		</div>
		<Footer />
	</div>
);

export default Nodes;
