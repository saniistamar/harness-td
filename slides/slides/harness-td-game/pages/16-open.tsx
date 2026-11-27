import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, monoStyle, proseStyle } from '../theme';

const QUESTIONS = [
	'Does per-program energy create the module-versus-depth tension we want, or does it make every module feel the same?',
	'Is the wave AI’s reason row enough to learn from, or does it leak the next choice?',
	'Are four weapon families enough verbs, or does the tree need a support family?',
	'Should the scorecard be public, or stay a harness?',
	'Does the slot lane read at demo distance without a timer?',
	'How much of the tech tree should the agent see before it buys?',
	'What does the run converge to: a wall, a plateau, or a reset that carries something?',
	'Does the agent have time to act between slots as the lane accelerates?',
] as const;

const Open: Page = () => (
	<div style={base}>
		<Head
			kicker="16 · open"
			title="eight questions, no answers"
			lede="These are the real gaps in the new ruleset. They stay open here rather than becoming invented rules."
		/>
		<Spread
			frame={
				<Frame tag="MECHANISM 16 — DECISION GAPS">
					<div style={{ padding: '20px 24px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
						{QUESTIONS.map((q, i) => (
							<div key={q} style={{ display: 'flex', gap: 12, alignItems: 'baseline', padding: '9px 0', borderTop: i === 0 ? undefined : `1px solid ${C.ring}` }}>
								<span style={{ fontFamily: MONO, fontSize: 12, color: C.muted }}>0{i + 1}</span>
								<Claim kind="question" />
								<span style={{ ...proseStyle, fontSize: 17 }}>{q}</span>
							</div>
						))}
						<div style={{ flex: 1 }} />
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 12 }}>
							<div style={{ fontFamily: DISPLAY, fontSize: 26, fontWeight: 600 }}>
								the sketch is a reading of the source, not a second source
							</div>
							<div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 6 }}>
								screens: harness-td-pie · dated 2026-11-27 · source wins
							</div>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="source" cite="harness-td-game · this spread">
				<Claim kind="question" />
				The new ruleset is a proposal. It is not implemented. The deck marks the unbuilt parts and keeps
				the open questions visible.
			</Margin>
			<Margin kind="rule" cite="harness-td/014 D7">
				<Claim kind="settled" />
				Sketches illustrate; docs are authority. When the two disagree, the docs win. This pass updates
				both; the docs land last and then rule.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Open;
