import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import { NodeBox } from '../components/Plain';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

const BUDGET = [
	['cap', '24e', 'energy I + II'],
	['used', '12e', 'five nodes'],
	['headroom', '12e', 'two utility nodes'],
] as const;

const Programs: Page = () => (
	<div style={base}>
		<Head
			kicker="08 · the program"
			title="energy is the program budget"
			lede="Each node draws from the program’s energy cap. The tree raises the cap. A load over the cap is refused; the old program keeps running."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 08 — THE ENERGY BUDGET">
					<div style={{ padding: '18px 24px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 12 }}>
						<div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
							<span style={labelStyle}>one program · one energy pool</span>
							<span style={{ ...monoStyle, fontSize: 11, color: C.muted }}>flow spends ticks · every node spends energy</span>
						</div>
						<div style={{ flex: 1, minHeight: 0 }}>
							<svg viewBox="0 0 1000 420" style={{ width: '100%', height: '100%' }} aria-hidden>
								<path d="M290 80 L350 80 M590 80 L650 80" stroke={C.ivory} strokeWidth={2} fill="none" />
								<path d="M470 170 L470 250 M780 170 L780 250" stroke={C.amberDeep} strokeWidth={2} strokeDasharray="6 6" fill="none" />
								<NodeBox x={50} y={40} kind="flow" title="decide" cost="40t · 5e" />
								<NodeBox x={350} y={40} kind="flow" title="rotate" cost="6t · 2e" />
								<NodeBox x={650} y={40} kind="flow" title="fire" cost="4t · 2e" />
								<NodeBox x={350} y={250} kind="value" title="target" cost="1t · 1e" />
								<NodeBox x={650} y={250} kind="value" title="value.if" cost="1t · 2e" />
								<text x={50} y={350} fill={C.muted} fontFamily={MONO} fontSize={11}>
									t = ticks spent · e = energy drawn · the cap is the sum of the nodes
								</text>
							</svg>
						</div>
						<div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 9 }}>
							{BUDGET.map(([k, v, note]) => (
								<div key={k} style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '9px 11px' }}>
									<div style={{ fontFamily: MONO, fontSize: 9, color: C.muted }}>{k}</div>
									<div style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: 700, color: k === 'headroom' ? 'var(--osd-accent)' : C.ivory }}>{v}</div>
									<div style={{ fontFamily: MONO, fontSize: 9, color: C.muted }}>{note}</div>
								</div>
							))}
						</div>
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 9, display: 'flex', justifyContent: 'space-between', gap: 16 }}>
							<span style={{ ...monoStyle, fontSize: 11, color: C.muted }}>
								256 nodes is the safety rail · energy is the design budget
							</span>
							<span style={{ ...monoStyle, fontSize: 11, color: 'var(--osd-accent)' }}>
								over cap → E_ENERGY → the old program keeps running
							</span>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="rule" cite="harness-td/014 D3">
				<Claim kind="proposed" />
				Energy is per program, not a shared world pool. The tree raises the cap for every module.
				The agent can query the catalog and the current usage before it loads.
			</Margin>
			<Margin kind="source" cite="docs/architecture.md § The language model; 006 D3">
				<Claim kind="settled" />
				Compile validates before staging; a refused load leaves the old program. Hot-swap still carries
				the frame by node id. Decide nodes keep their tick and oracle cost.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Programs;
