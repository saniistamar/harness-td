import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import { Field } from '../components/Plain';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const CAPS = [
	['boot (the free kit)', '5', '—'],
	['modules II', '6', '55c'],
	['tier ladder', '7 → 10', '60c ×2 · bound 4'],
] as const;

const COSTS = ['10', '20', '40', '80', '160', '320'] as const;

const Modules: Page = () => (
	<div style={base}>
		<Head
			kicker="07 · the modules"
			title="modules are the active count"
			lede="A module is a square on the field with a program inside. The cap is a tree upgrade. Placement is a credit sink that shares the one wallet with the tree."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 07 — MODULE CAP">
					<div style={{ display: 'flex', gap: 16, height: '100%', padding: 18, boxSizing: 'border-box' }}>
						<div style={{ width: 400, minWidth: 0 }}>
							<Field enemies={3} modules={5} />
						</div>
						<div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
							<div>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
									<span style={labelStyle}>the cap ladder</span>
									<Claim kind="proposed" />
								</div>
								<div style={{ display: 'flex', gap: 8, marginTop: 9 }}>
									{CAPS.map(([name, cap, cost]) => (
										<div key={name} style={{ flex: 1, border: `1px solid ${C.ring}`, background: C.surface, padding: '9px 11px' }}>
											<div style={{ fontFamily: MONO, fontSize: 9, color: C.muted }}>{name}</div>
											<div style={{ fontFamily: DISPLAY, fontSize: 28, fontWeight: 700, color: 'var(--osd-accent)' }}>{cap}</div>
											<div style={{ fontFamily: MONO, fontSize: 10, color: C.muted }}>{cost}</div>
										</div>
									))}
								</div>
							</div>
							<div>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
									<span style={labelStyle}>placement cost by count</span>
									<Claim kind="settled" />
								</div>
								<div style={{ display: 'flex', gap: 6, marginTop: 9 }}>
									{COSTS.map((cost, i) => (
										<div key={cost} style={{ flex: 1, borderTop: `1px solid ${C.ring}`, paddingTop: 6 }}>
											<div style={{ fontFamily: MONO, fontSize: 9, color: C.muted }}>{i + 1}st</div>
											<div style={{ fontFamily: MONO, fontSize: 17, color: i < 4 ? C.ivory : C.muted }}>{cost}</div>
										</div>
									))}
								</div>
								<div style={{ ...monoStyle, fontSize: 10, color: C.muted, marginTop: 5 }}>
									10 · 2^n · the tree and the field compete for the same credits
								</div>
							</div>
							<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 12 }}>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
									<span style={labelStyle}>the roster reads shape</span>
									<Claim kind="settled" />
								</div>
								<div style={{ display: 'flex', gap: 14, marginTop: 9, ...monoStyle, fontSize: 12, color: C.muted }}>
									<span>■ live</span>
									<span>□ staged</span>
									<span>▨ refused</span>
									<span>— empty</span>
								</div>
							</div>
							<div style={{ flex: 1 }} />
							<div style={{ ...monoStyle, fontSize: 11, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 9 }}>
								UI says <span style={{ color: 'var(--osd-accent)' }}>modules</span> or <span style={{ color: 'var(--osd-accent)' }}>module cap</span>. The server refuses over-cap placement with <span style={{ color: C.danger }}>E_MODULE_CAP</span>.
							</div>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/014 D4">
				<Claim kind="proposed" />
				Module cap is a tech-tree branch. A purchase raises the count; placements still cost the
				exponential ladder. The one wallet makes a second module compete with an energy tier; its
				program also draws from the shared pool.
			</Margin>
			<Margin kind="source" cite="harness-td/018 R19; harness-td/018 R45">
				<Claim kind="settled" />
				Placement is server-authorized, uses the keepout and arena clamp, and refunds nothing on
				removal. The cap gates at its home: E_MODULE_CAP at placement against the live cap, E_ENERGY
				at the load.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Modules;
