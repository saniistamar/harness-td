import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Stat from '../components/Stat';
import content from '../../../content/content.json';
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
			the content database
		</h1>
		<p style={{ ...proseStyle, fontSize: 23, maxWidth: 1250, margin: '18px 0 0' }}>
			One authored copy of harness-td's game data. The kernel owns it, the generator writes it, the
			kernel tests gate it — and the decks and the client read the same artifact. The module reads the
			vocabulary constants today; the first implementation merges the rest. This deck is a review pass
			over that artifact.
		</p>
		<div style={{ display: 'flex', gap: 34, marginTop: 30, flex: 1, minHeight: 0 }}>
			<div style={{ flex: 1.35, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
				<div style={{ ...labelStyle, marginBottom: 10 }}>what the artifact holds · the pinned counts</div>
				<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
					<Stat value={content.enemies.length} label="enemies" />
					<Stat value={content.squads.length} label="squads" />
					<Stat value={content.weapons.length} label="weapons" />
					<Stat value={content.techTree.length} label="tech nodes" />
					<Stat value={content.waves.length} label="wave anchors" />
					<Stat value={content.nodes.length} label="node defs" />
					<Stat value={content.scorecard.situations.length} label="situations" />
					<Stat value={content.scorecard.programs.length} label="ref programs" accent />
				</div>
				<div style={{ ...monoStyle, fontSize: 13, color: C.muted, marginTop: 16 }}>
					<Claim kind="settled" />the counts are assertions in <span style={{ color: 'var(--osd-accent)' }}>htd-kernel/tests/content.rs</span> —
					the deck derives them from the artifact, never restates them by hand
				</div>
				<div style={{ flex: 1 }} />
				<div style={{ ...citeStyle, borderTop: `1px solid ${C.ring}`, paddingTop: 10 }}>
					urn:harness-td:content:v{content.version} · module base budget {content.energyCapBase} · boot 20 · wallet start {content.economy.walletStart}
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
						<Claim kind="settled" />The kernel tests are the validation gate; the decks trust the
						artifact. Nothing here re-checks the artifact — it reviews what the gate already pins.
					</p>
				</div>
				<div style={{ ...plateStyle, padding: 16, borderColor: 'var(--osd-accent)' }}>
					<div style={labelStyle}>the copies</div>
					<p style={{ ...proseStyle, fontSize: 17, margin: '8px 0 0' }}>
						<Claim kind="settled" />generate writes six files across four destinations — the kernel
						dist and schemas,{' '}
						<span style={{ fontFamily: '"Spline Sans Mono", ui-monospace, monospace', fontSize: 15 }}>slides/content/</span> (this
						deck's import) and{' '}
						<span style={{ fontFamily: '"Spline Sans Mono", ui-monospace, monospace', fontSize: 15 }}>htd-web/src/</span> (the
						client's). Cargo asserts the copies byte-identical.
					</p>
				</div>
				<div style={{ ...citeStyle, marginTop: 'auto' }}>
					sources: htd-kernel/tests/content.rs · htd-kernel/src/bin/generate.rs · docs/architecture.md
				</div>
			</div>
		</div>
		<Footer />
	</div>
);

export default Cover;
