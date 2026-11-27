import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import { Meter } from '../components/Plain';
import { EnemyGlyph, type EnemyShape } from '../components/EnemyCard';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle, proseStyle } from '../theme';

const LEAKS: ReadonlyArray<readonly [EnemyShape, string, string]> = [
	['triangle', 'chaser', '−5'],
	['fork', 'swarm', '−3'],
	['hexagon', 'tank', '−10'],
	['ring', 'shield', '−15'],
] as const;

const Health: Page = () => (
	<div style={base}>
		<Head
			kicker="02 · the tower"
			title="health is one number"
			lede="There is no repair rule and no bite timer. Contact removes an enemy and subtracts its authored leak value."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 02 — INTEGRITY">
					<div style={{ padding: '22px 28px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 22 }}>
						<Meter value={100} label="start · 100" />
						<Meter value={48} label="warn · at 50" />
						<Meter value={18} label="danger · at 25" />
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 14 }}>
							<div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
								<span style={labelStyle}>leak value · catalog data</span>
								<Claim kind="proposed" />
								<span style={{ ...monoStyle, fontSize: 11, color: C.muted, marginLeft: 'auto' }}>not an archetype switch</span>
							</div>
							<div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
								{LEAKS.map(([shape, name, amount]) => (
									<div key={name} style={{ flex: 1, border: `1px solid ${C.ring}`, padding: '9px 11px', display: 'flex', gap: 8, alignItems: 'center' }}>
										<svg viewBox="-40 -40 80 80" style={{ width: 34, height: 34, flexShrink: 0 }} aria-hidden>
											<EnemyGlyph shape={shape} scale={0.7} />
										</svg>
										<div>
											<div style={{ fontFamily: DISPLAY, fontSize: 20 }}>{name}</div>
											<div style={{ fontFamily: MONO, fontSize: 21, color: 'var(--osd-accent)' }}>{amount}</div>
										</div>
									</div>
								))}
							</div>
						</div>
						<div style={{ flex: 1 }} />
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 12 }}>
							<div style={{ ...proseStyle, fontSize: 16 }}>
								<span style={{ color: 'var(--osd-accent)' }}>at zero:</span> the field clears · integrity returns to 100 ·
								the wave restarts at slot 0 with the same point budget and slot count
							</div>
							<div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 6 }}>
								wallet · modules · programs · tree purchases return to the wave-boundary snapshot ·
								the attempt’s bounty is forfeited
							</div>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/014 D1">
				<Claim kind="proposed" />
				A wave restart is a state reset, not a run reset. The wave number stays. The point budget and
				slot count are re-offered. The wallet, module placements, loaded programs and tree purchases
				return to the wave-boundary snapshot; the attempt’s bounty is forfeited. The lane returns to
				slot 0.
			</Margin>
			<Margin kind="source" cite="world.rs:168-188; harness-td/011 D3">
				<Claim kind="settled" />
				Movement ends on contact. The enemy is removed and its leak value leaves integrity. The shape
				of the rule survives the ruleset change; the values become catalog data.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Health;
