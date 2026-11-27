import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Table, { type Col } from '../components/Table';
import { content } from '../../data';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle, plateStyle } from '../theme';

const cheapest = Math.min(...content.squads.map((s) => s.cost));

const waveCols: Col[] = [
	{ key: 'wave', label: 'wave', width: 0.5, align: 'center' },
	{ key: 'budget', label: 'budget', width: 0.6, align: 'center' },
	{ key: 'slots', label: 'slots', width: 0.5, align: 'center' },
	{ key: 'pps', label: 'pts / slot', width: 0.7, align: 'center' },
	{ key: 'fills', label: 'cheapest-squad fills', width: 0.9, align: 'center' },
];

const Plate = ({ label, children }: { label: string; children: React.ReactNode }) => (
	<div style={{ ...plateStyle, padding: '14px 16px' }}>
		<div style={labelStyle}>{label}</div>
		<div style={{ ...monoStyle, fontSize: 13, color: C.ivory, marginTop: 8, lineHeight: 1.5 }}>{children}</div>
	</div>
);

const WavesEconomy: Page = () => (
	<div style={base}>
		<Head
			kicker="07 · waves and economy"
			title="the ladder and the one wallet"
			lede="Five authored anchors and one slot cooldown; the run formula interpolates between anchors and continues past them. Kills pay into one wallet; placement, moves and the tree spend from it."
		/>
		<div style={{ display: 'flex', gap: 34, marginTop: 24, flex: 1, minHeight: 0 }}>
			<div style={{ flex: 1.15, minWidth: 0 }}>
				<Frame tag="ARTIFACT 07 — THE WAVE LADDER">
					<div style={{ padding: '16px 20px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
						<Table
							cols={waveCols}
							rows={content.waves.anchors.map((w) => [
								w.wave,
								w.budget,
								w.slots,
								w.pointsPerSlot,
								`${Math.floor(w.budget / cheapest)} × swarm line`,
							])}
						/>
						<div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 14 }}>
							<Claim kind="settled" />every anchor satisfies budget == slots × pts/slot, and every budget covers its slots at
							the {cheapest}-point cheapest squad — both are load-time assertions
						</div>
						<div style={{ flex: 1 }} />
						<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginTop: 12 }}>
							<div style={{ border: `1px solid var(--osd-accent)`, background: C.node, borderRadius: 'var(--osd-radius)', padding: '8px 10px', textAlign: 'center' }}>
								<div style={{ fontFamily: MONO, fontSize: 9, color: C.muted }}>slot cooldown X</div>
								<div style={{ fontFamily: DISPLAY, fontSize: 24, fontWeight: 700, color: 'var(--osd-accent)' }}>{content.waves.cooldownTicks} ticks</div>
							</div>
							<div style={{ border: `1px solid ${C.ring}`, background: C.node, borderRadius: 'var(--osd-radius)', padding: '8px 10px', textAlign: 'center' }}>
								<div style={{ fontFamily: MONO, fontSize: 9, color: C.muted }}>first-ready stagger</div>
								<div style={{ fontFamily: DISPLAY, fontSize: 24, fontWeight: 700, color: C.ivory }}>⌊s·X/S⌋</div>
							</div>
							<div style={{ border: `1px solid ${C.ring}`, background: C.node, borderRadius: 'var(--osd-radius)', padding: '8px 10px', textAlign: 'center' }}>
								<div style={{ fontFamily: MONO, fontSize: 9, color: C.muted }}>past the last anchor</div>
								<div style={{ fontFamily: DISPLAY, fontSize: 24, fontWeight: 700, color: C.ivory }}>+12 / wave</div>
							</div>
						</div>
						<div style={{ ...monoStyle, fontSize: 11.5, color: C.muted, marginTop: 10 }}>
							one global cooldown: a spent slot refills {content.waves.cooldownTicks} ticks later · the plan’s first-readies stagger the slots at ⌊s·X/S⌋ · between anchors the budget and slot count interpolate linearly, slots round down · past w10 slots track the budget through the last anchor’s points per slot
						</div>
					</div>
				</Frame>
			</div>
			<div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
				<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
					<div style={{ ...plateStyle, padding: '14px 16px', borderColor: 'var(--osd-accent)' }}>
						<div style={labelStyle}>wallet start</div>
						<div style={{ fontFamily: DISPLAY, fontSize: 42, fontWeight: 700, color: 'var(--osd-accent)', marginTop: 6 }}>
							{content.economy.walletStart}
						</div>
						<div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 4 }}>two placements and change</div>
					</div>
					<div style={{ ...plateStyle, padding: '14px 16px' }}>
						<div style={labelStyle}>pre-kit energy base</div>
						<div style={{ fontFamily: DISPLAY, fontSize: 42, fontWeight: 700, color: C.ivory, marginTop: 6 }}>{content.energyCapBase}</div>
						<div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 4 }}>the starting kit's +2 raises it to boot 20; the tree's raises sum on purchase</div>
					</div>
				</div>
				<Plate label="placement · the widening sink">
					{content.economy.placementBase} · {content.economy.placementExponent}
					<sup>n</sup> — the n-th placement costs the base times the exponent to the n
				</Plate>
				<Plate label="move cost · as the gdd writes it">
					<span style={{ color: 'var(--osd-accent)' }}>{content.economy.moveCostNote}</span> · floored at held credits; removal
					refunds nothing
				</Plate>
				<Plate label="wave buy rule · pooled">
					{content.economy.waveBuyRule}
				</Plate>
				<Plate label="kill payout · as the gdd writes it">
					<span style={{ color: 'var(--osd-accent)' }}>{content.economy.payoutRule}</span> — flat by invariant: bounty ==
					points / 2 on every record
				</Plate>
				<div style={{ ...plateStyle, padding: '14px 16px', flex: 1 }}>
					<div style={labelStyle}>the tension</div>
					<div style={{ ...monoStyle, fontSize: 12.5, color: C.muted, marginTop: 8, lineHeight: 1.5 }}>
						<Claim kind="proposed" />one wallet: a module now or a tier now. The wave ladder sets income; the tree sets depth;
						the shared cap sets how much program the credits may run.
					</div>
				</div>
			</div>
		</div>
		<Footer />
	</div>
);

export default WavesEconomy;
