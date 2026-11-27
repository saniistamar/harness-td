import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import content from '../../../content/content.json';
import { C, DISPLAY, MONO, base, monoStyle } from '../theme';

const QUESTIONS: Array<[string, string, string]> = [
	[
		'wave horizon',
		'The tree and the caps are finite; the budget keeps climbing and the last authored anchor is wave 10. Does the run converge to a wall, a plateau, or a reset that carries something?',
		'debt 11 · docs/architecture.md',
	],
	[
		'histogram home',
		"The folds are designed expectations; the cargo tests pin the prototype roster. Where does the new roster's histogram live — a post-wave panel, journal rows, or harness-only output? The producing rows do not exist yet.",
		'the scorecard contract · debt 12',
	],
	[
		'reference-program pressure',
		`The six fixtures are hand-priced; mixed draws ${content.energyCapBase - 1} of ${content.energyCapBase}. Does one mixed program crowd the shared cap, and what axis measures several cheap programs against it?`,
		'tests/content.rs · debt 18',
	],
	[
		'per-family lead',
		'Lead is one factor per weapon — bullet 14, shell 8, beam and wave 0. Does a family-wide factor hold across squad speeds and hulls, or does targeting need per-pair tuning?',
		'weapons[].lead · the dominance debt',
	],
	[
		'value-node pricing',
		'Every value node draws 1 energy and pays no ticks; value.if draws 2. Is pure-function pricing the right deal, or does the select node set a precedent the arithmetic must follow?',
		'nodes[].ticks, nodes[].energy',
	],
	[
		'web editor wasm',
		'The browser reads the artifact and the authoring desk is retired. Would a wasm build of the kernel re-open the write path inside the editor, or does authoring stay with the agent?',
		'debt 17 · the mirror snapshot',
	],
];

const Open: Page = () => (
	<div style={base}>
		<Head
			kicker="12 · open"
			title="six questions the artifact cannot answer"
			lede="What the database pins and what it only frames. These stay questions here; inventing answers would be a second source."
		/>
		<div style={{ marginTop: 24, flex: 1, minHeight: 0 }}>
			<Frame tag="OPEN 12 — DECISION GAPS">
				<div style={{ padding: '16px 22px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column' }}>
					<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr 1fr', gap: 12, flex: 1, minHeight: 0 }}>
						{QUESTIONS.map(([name, body, cite], i) => (
							<div
								key={name}
								style={{
									border: `1px solid ${C.ring}`,
									borderRadius: 'var(--osd-radius)',
									background: C.surface,
									padding: '12px 16px',
									display: 'flex',
									flexDirection: 'column',
									minWidth: 0,
								}}
							>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
									<span style={{ fontFamily: MONO, fontSize: 11, color: C.muted }}>{String(i + 1).padStart(2, '0')}</span>
									<span style={{ fontFamily: DISPLAY, fontSize: 23, fontWeight: 600 }}>{name}</span>
									<Claim kind="question" />
								</div>
								<div style={{ fontFamily: MONO, fontSize: 12, lineHeight: 1.45, color: C.muted, marginTop: 7, flex: 1 }}>{body}</div>
							<div style={{ fontFamily: MONO, fontSize: 10.5, color: 'var(--osd-accent)', marginTop: 6, borderTop: `1px solid ${C.ringFaint}`, paddingTop: 5 }}>
									{cite}
								</div>
							</div>
						))}
					</div>
					<div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 12, paddingTop: 8, borderTop: `1px solid ${C.ring}` }}>
						<Claim kind="settled" />the deck reads · the kernel gates · the docs rule — when review and source disagree, the
						source wins
					</div>
				</div>
			</Frame>
		</div>
		<Footer />
	</div>
);

export default Open;
