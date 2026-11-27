import type { Page } from '@open-slide/core';
import { content } from '../../data';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const economy = content.economy;

// One bounty table argues the payout rule; the yield is an invariant.
const YIELDS = content.enemies.map((enemy) => [enemy.name, `${enemy.points} pt`, `${enemy.bounty}c`]);

const SINKS = [
	['place a module', `${economy.placementBase} · ${economy.placementExponent}^n`, 'the field gets wider'],
	['move a module', economy.moveCostNote, 'the field gets repositioned'],
	['buy a tree node', 'tier price · ladders double', 'the run gets deeper'],
] as const;

const Economy: Page = () => (
	<div style={base}>
		<Head
			kicker="11 · the economy"
			title="one wallet, three sinks"
			lede={`Kills pay credits — flat. A kill pays the enemy's bounty, exactly its points over two, and the wave pays out at most half its budget. Placement, moves and the tech tree spend the same credits. Boot starts at ${economy.walletStart} — enough for two placements.`}
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 11 — THE ONE WALLET">
					<div style={{ padding: '18px 24px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 14 }}>
						<div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
							<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '10px 14px', fontFamily: MONO, fontSize: 12 }}>
								kills · bounty = points / 2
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
								<span style={labelStyle}>one yield rule · {economy.payoutRule}</span>
								<Claim kind="settled" />
							</div>
							<div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr 0.8fr', gap: 8, marginTop: 10 }}>
								<span style={{ fontFamily: MONO, fontSize: 11, color: C.muted }}>enemy</span>
								<span style={{ fontFamily: MONO, fontSize: 11, color: C.muted, textAlign: 'center' }}>points</span>
								<span style={{ fontFamily: MONO, fontSize: 11, color: C.muted, textAlign: 'center' }}>bounty</span>
								{YIELDS.map(([name, points, bounty]) => (
									<div key={name} style={{ display: 'contents' }}>
										<span style={{ fontFamily: DISPLAY, fontSize: 20 }}>{name}</span>
										<span style={{ fontFamily: MONO, fontSize: 15, color: C.ivory, textAlign: 'center', borderTop: `1px solid ${C.ring}`, padding: '6px 0' }}>{points}</span>
										<span style={{ fontFamily: MONO, fontSize: 15, color: 'var(--osd-accent)', textAlign: 'center', borderTop: `1px solid ${C.ring}`, padding: '6px 0' }}>{bounty}</span>
									</div>
								))}
							</div>
							<div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 6 }}>
								flat by invariant — no pay rise per wave, no wave multiplier · income grows with the wave budget alone · the paid counter survives a death restart, so a re-attempt pays only the unearned remainder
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
								<Claim kind="proposed" />the board’s counters are world facts · no income meter, no idle accrual
							</span>
							<span style={{ ...monoStyle, fontSize: 11, color: 'var(--osd-accent)' }}>
								no second currency · no idle accrual
							</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/019 D3">
				<Claim kind="proposed" />
				One wallet is the tension: a module now or a tier now. The tier prices are balance knobs; the
				ladders double per tier — an unbounded energy ladder, a bounded module ladder. The deck shows
				the shape, not a pinned tune.
			</Margin>
			<Margin kind="source" cite="harness-td/019 D3; harness-td/019 R2">
				<Claim kind="settled" />
				The wallet starts at 30. The pay rise per wave retires: bounty is flat and the wave pool caps
				the payout at half the budget. Staying on a wave on purpose retires with it — the clear gates
				the wave end, the clock keeps running, and a wave you linger on leaks integrity for nothing.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Economy;
