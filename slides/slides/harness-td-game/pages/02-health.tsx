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
								<span style={labelStyle}>leak value · authored per enemy</span>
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
								<span style={{ color: 'var(--osd-accent)' }}>at zero:</span> the field clears · integrity refills ·
								every slot is ready · the wave re-plans with a fresh nonce · the clock keeps running
							</div>
							<div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 6 }}>
								wallet · modules · programs · tree purchases stay as they are · nothing rolls back ·
								a death is a legal concede that costs time
							</div>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/018 D2">
				<Claim kind="proposed" />
				A death restarts the wave; nothing rolls back. The wave number stays. The wallet, placements,
				programs and tree purchases stay as they are. The field clears, integrity refills, every slot
				is ready, and the AI re-plans with a fresh nonce. The clock keeps running: a death is a legal
				concede that costs time.
			</Margin>
			<Margin kind="source" cite="harness-td/011 D3; harness-td/018 D2">
				<Claim kind="settled" />
				Movement ends on contact. The enemy is removed and its authored leak value leaves integrity.
				The values are authored data, not an archetype switch.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Health;
