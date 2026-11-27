import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Stat from '../components/Stat';
import { content } from '../../data';
import { C, DISPLAY, base, citeStyle, kickerStyle, labelStyle, monoStyle, plateStyle, proseStyle } from '../theme';

const Cover: Page = () => (
	<div style={base}>
		<div style={kickerStyle}>THE ARTIFACT · VERSION {content.version} · 2026-11-27</div>
		<h1
			style={{
				fontFamily: DISPLAY,
				fontSize: 92,
				fontWeight: 700,
				lineHeight: 1,
				margin: '20px 0 0',
				textTransform: 'lowercase',
			}}
		>
			the game data
		</h1>
		<p style={{ ...proseStyle, fontSize: 23, maxWidth: 1250, margin: '18px 0 0' }}>
			One authored copy of harness-td's game data. <span style={{ fontFamily: '"Spline Sans Mono", ui-monospace, monospace' }}>data/game</span> carries
			the nine collections; <span style={{ fontFamily: '"Spline Sans Mono", ui-monospace, monospace' }}>data/schema</span>'s hand-written JSON Schema is
			the shape authority; the module parses the data directly. This deck is a review pass over that data.
		</p>
		<div style={{ display: 'flex', gap: 34, marginTop: 30, flex: 1, minHeight: 0 }}>
			<div style={{ flex: 1.35, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
				<div style={{ ...labelStyle, marginBottom: 10 }}>what the data holds · the pinned counts</div>
				<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
					<Stat value={content.enemies.length} label="enemies" />
					<Stat value={content.squads.length} label="squads" />
					<Stat value={content.weapons.length} label="weapons" />
					<Stat value={content.techTree.length} label="tech nodes" />
					<Stat value={content.waves.anchors.length} label="wave anchors" />
					<Stat value={content.nodes.length} label="node defs" />
					<Stat value={content.scorecard.situations.length} label="situations" />
					<Stat value={content.scorecard.programs.length} label="ref programs" accent />
				</div>
				<div style={{ ...monoStyle, fontSize: 13, color: C.muted, marginTop: 16 }}>
					<Claim kind="settled" />the counts are load-time assertions in the module’s content constructor —
					the deck derives them from the data, never restates them by hand
				</div>
				<div style={{ flex: 1 }} />
				<div style={{ ...citeStyle, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
					urn:harness-td:content:v{content.version} · cap base {content.energyCapBase} (boot {content.energyCapBase + 2} with the kit) · module cap base {content.moduleCapBase} · wallet start {content.economy.walletStart}
				</div>
			</div>
			<div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
				<div style={{ ...plateStyle, padding: 16 }}>
					<div style={labelStyle}>what this is</div>
					<p style={{ ...proseStyle, fontSize: 17, margin: '8px 0 0' }}>
						A dense read of every section: schema, enemies, squads, weapons, tree, waves, economy,
						node catalogue, scorecard — then the pacing the numbers imply.
					</p>
				</div>
				<div style={{ ...plateStyle, padding: 16 }}>
					<div style={labelStyle}>the gate</div>
					<p style={{ ...proseStyle, fontSize: 17, margin: '8px 0 0' }}>
						<Claim kind="settled" />Two gates: the schemas own required fields, enums and shapes
						(deny_unknown_fields at the parse); the module’s constructor owns the cross-file arithmetic
						the schema cannot express — the feasibility rule, the cap sums, the flat yield. Nothing here
						re-checks the data — it reviews what the gates already pin.
					</p>
				</div>
				<div style={{ ...plateStyle, padding: 16, borderColor: 'var(--osd-accent)' }}>
					<div style={labelStyle}>the sources</div>
					<p style={{ ...proseStyle, fontSize: 17, margin: '8px 0 0' }}>
						<Claim kind="settled" /><span style={{ fontFamily: '"Spline Sans Mono", ui-monospace, monospace', fontSize: 15 }}>data/game/</span> is
						the only source; <span style={{ fontFamily: '"Spline Sans Mono", ui-monospace, monospace', fontSize: 15 }}>data/schema/</span> pins
						the shapes. The decks reassemble the nine files through <span style={{ fontFamily: '"Spline Sans Mono", ui-monospace, monospace', fontSize: 15 }}>slides/slides/data.ts</span>;
						the client imports the same files and validates with ajv.
					</p>
				</div>
				<div style={{ ...citeStyle, marginTop: 'auto' }}>
					sources: data/game/ · data/schema/ · docs/architecture.md
				</div>
			</div>
		</div>
		<Footer />
	</div>
);

export default Cover;
