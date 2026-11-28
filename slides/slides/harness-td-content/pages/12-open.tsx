import type { Page } from '@open-slide/core';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import { C, DISPLAY, MONO, base, monoStyle } from '../theme';

const QUESTIONS: Array<[string, string, string]> = [
	[
		'wave horizon',
		'The tree and the caps are finite; the budget keeps climbing and the last authored anchor is wave 10. Does the run converge to a wall, a plateau, or a reset that carries something?',
		'waves.json · tech-tree.json',
	],
	[
		'histogram home',
		"The folds are designed expectations; the harness measures them. Where does the new roster's histogram live — a post-wave panel, journal rows, or harness-only output? The producing rows do not exist yet.",
		'scorecard.json',
	],
	[
		'reference-program pressure',
		`The six fixtures are hand-priced; the mixed fixture draws 20 of the boot kit's cap 20 — nodes plus its two wired weapon records. Does one mixed program crowd the shared cap, and what axis measures several cheap programs against it?`,
		'scorecard.json · nodes.json',
	],
	[
		'per-family lead',
		'Lead is one factor per weapon — bullet 14, shell 8, beam and wave 0. Does a family-wide factor hold across squad speeds and hulls, or does targeting need per-pair tuning?',
		'weapons.json',
	],
	[
		'value-node pricing',
		'Every value node draws 1 energy and pays no ticks; value.if draws 2. Is pure-function pricing the right deal, or does the select node set a precedent the arithmetic must follow?',
		'nodes.json',
	],
	[
		'web editor wasm',
		'The browser reads the data and validates it with ajv; authoring stays with the agent — is there any reviewed write path worth wanting back?',
		'nodes.json · weapons.json',
	],
];

const Open: Page = () => (
	<div style={base}>
		<Head
			kicker="12 · open"
			title="six questions the data cannot answer"
			lede="What the data pins and what it only frames. These stay questions here; inventing answers would be a second source."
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
								</div>
								<div style={{ fontFamily: MONO, fontSize: 12, lineHeight: 1.45, color: C.muted, marginTop: 7, flex: 1 }}>{body}</div>
							<div style={{ fontFamily: MONO, fontSize: 10.5, color: 'var(--osd-accent)', marginTop: 6, borderTop: `1px solid ${C.ringFaint}`, paddingTop: 5 }}>
									{cite}
								</div>
							</div>
						))}
					</div>
					<div style={{ ...monoStyle, fontSize: 12, color: C.muted, marginTop: 12, paddingTop: 8, borderTop: `1px solid ${C.ring}` }}>
						this deck is a generated review · the schemas gate · where review and source disagree, the data wins over the deck
					</div>
				</div>
			</Frame>
		</div>
		<Footer />
	</div>
);

export default Open;
