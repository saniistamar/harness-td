import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, monoStyle, proseStyle } from '../theme';

const QUESTIONS = [
	'Does the slot lane still read as one dial when every wave has a different slot count?',
	'Does the tech tree read at demo distance, or does it need a branch-by-branch crop?',
	'Are the four enemy records distinct enough without a label?',
	'Does the energy meter belong on the board or only in the inspector?',
	'Do the two showcases prove the libs, or do they just add surfaces?',
	'Does the warm palette hold up under the new board density?',
	'Do the agent and its program read at demo distance, or only the wave?',
	'What does the run converge to after the tree and the caps are bought?',
] as const;

const Open: Page = () => (
	<div style={base}>
		<Head
			kicker="13 · open"
			title="eight things to decide"
			lede="Questions about the drawing and the screens, not the engine. Each one can change a page here without touching the game."
		/>
		<Spread
			frame={
				<Frame tag="LANGUAGE 06 — BEFORE IMPLEMENTATION">
					<div style={{ padding: '18px 26px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
						{QUESTIONS.map((q, i) => (
							<div key={q} style={{ display: 'flex', gap: 12, alignItems: 'baseline', padding: '9px 0', borderTop: i === 0 ? undefined : `1px solid ${C.ring}` }}>
								<span style={{ fontFamily: MONO, fontSize: 12, color: C.muted }}>0{i + 1}</span>
								<Claim kind="question" />
								<span style={{ ...proseStyle, fontSize: 17 }}>{q}</span>
							</div>
						))}
						<div style={{ flex: 1 }} />
						<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 12 }}>
							<div style={{ fontFamily: DISPLAY, fontSize: 25, fontWeight: 600 }}>
								one skin for the same world — never a second ruleset
							</div>
							<div style={{ ...monoStyle, fontSize: 11, color: C.muted, marginTop: 6 }}>
								sources win · dated 2026-11-27
							</div>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="screen" cite="harness-td/014 D6; htd-web/DESIGN.md § Do's and Don'ts">
				<Claim kind="settled" />
				The incumbent forbids gradients, glass and a second accent. Any answer that adds one must
				supersede that decision, not quietly ignore it.
			</Margin>
			<Margin kind="rule" cite="harness-td/014 D7; htd-web/PRODUCT.md § Brand Commitments">
				<Claim kind="settled" />
				The name stays lowercase harness-td and the voice stays present-tense and unadorned. The skin
				changes neither. The open questions stay here, not in the rules.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Open;
