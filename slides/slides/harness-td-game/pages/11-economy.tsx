import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const PAYOUTS = [
	['chaser', '1', '1', '2', '3', '4'],
	['swarm', '1', '1', '2', '3', '4'],
	['tank', '3', '3', '6', '9', '12'],
	['shield', '4', '4', '8', '12', '16'],
] as const;

const SINKS = [
	['place a module', '10 · 2^n', 'the field gets wider'],
	['move a module', '1 + floor((w−1)/3)', 'the field gets repositioned'],
	['buy a tree node', 'tier cost', 'the run gets deeper'],
] as const;

const Economy: Page = () => (
	<div style={base}>
		<Head
			kicker="11 · the economy"
			title="one wallet, three sinks"
			lede="Kills pay credits. Placement, moves and the tech tree all spend the same credits. Boot starts at 30 — enough for two placements."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 11 — THE ONE WALLET">
					<div style={{ padding: '18px 24px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 14 }}>
						<div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
							<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '10px 14px', fontFamily: MONO, fontSize: 12 }}>
								kills · bounty × wave
							</div>
							<span style={{ fontFamily: MONO, fontSize: 18, color: C.muted }}>→</span>
							<div style={{ border: `1px solid var(--osd-accent)`, background: C.node, padding: '10px 18px', fontFamily: DISPLAY, fontSize: 28, fontWeight: 700, color: 'var(--osd-accent)' }}>
								credits
							</div>
							<span style={{ fontFamily: MONO, fontSize: 18, color: C.muted }}>→</span>
							<div style={{ display: 'flex', gap: 8, flex: 1 }}>
								{SINKS.map(([name]) => (
									<div key={name} style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.surface, padding: '9px 11px', fontFamily: MONO, fontSize: 11, color: C.ivory, textAlign: 'center' }}>
										{name}
									</div>
								))}
							</div>
						</div>
						<div>
							<div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
								<span style={labelStyle}>payout by wave · value × (1 + floor((wave−1)/2))</span>
								<Claim kind="settled" />
							</div>
							<div style={{ display: 'grid', gridTemplateColumns: '1.4fr repeat(5, 1fr)', gap: 8, marginTop: 10 }}>
								<span />
								{['w1', 'w2', 'w3', 'w5', 'w7'].map((w) => (
									<span key={w} style={{ fontFamily: MONO, fontSize: 11, color: C.muted, textAlign: 'center' }}>{w}</span>
								))}
								{PAYOUTS.map((row) => (
									<div key={row[0]} style={{ display: 'contents' }}>
										<span style={{ fontFamily: DISPLAY, fontSize: 21, alignSelf: 'center' }}>{row[0]}</span>
										{row.slice(1).map((v, i) => (
											<span key={i} style={{ fontFamily: MONO, fontSize: 17, color: 'var(--osd-accent)', textAlign: 'center', borderTop: `1px solid ${C.ring}`, padding: '8px 0' }}>{v}</span>
										))}
									</div>
								))}
							</div>
							<div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 6 }}>
								bounty roughly tracks point cost (1c per 2 pt, rounded up) — the AI’s squad choice does not set the income rate
							</div>
						</div>
						<div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
							{SINKS.map(([name, cost, note]) => (
								<div key={name} style={{ border: `1px solid ${C.ring}`, background: C.node, padding: '10px 12px' }}>
									<div style={{ fontFamily: MONO, fontSize: 9, color: C.muted }}>{name}</div>
									<div style={{ fontFamily: MONO, fontSize: 17, color: C.ivory, marginTop: 3 }}>{cost}</div>
									<div style={{ ...monoStyle, fontSize: 9, color: C.muted, marginTop: 3 }}>{note}</div>
								</div>
							))}
						</div>
						<div style={{ flex: 1 }} />
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 10, display: 'flex', justifyContent: 'space-between', gap: 16 }}>
							<span style={{ ...monoStyle, fontSize: 11, color: C.muted }}>
								<Claim kind="proposed" />income/min on the board is a rolling 30-second reading
							</span>
							<span style={{ ...monoStyle, fontSize: 11, color: 'var(--osd-accent)' }}>
								no second currency · no idle accrual
							</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/014 D4">
				<Claim kind="proposed" />
				One wallet is the tension: a module now or a tier now. The tree’s costs are balance constants;
				the deck shows the shape, not a pinned price.
			</Margin>
			<Margin kind="source" cite="world.rs:76-84; world.rs:1039-1046">
				<Claim kind="settled" />
				The wallet starts at 30. Kill pay rises with the wave, so camping early pays less than climbing.
				<Claim kind="proposed" /> A normal wave clear carries the wallet; a tower death restores the
				wave-boundary snapshot, including purchases. The shield bounty is rebalanced to 4 so bounty
				tracks point cost; the other bounties keep their source values.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Economy;
