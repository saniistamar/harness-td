import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Glyph, { type GlyphName } from '../components/Glyph';
import Head from '../components/Head';
import content from '../../../content/content.json';
import { C, DISPLAY, MONO, base, monoStyle } from '../theme';

const tagOptions =
	content.nodes.find((n) => n.key === 'value.target_tag')?.fields.find((f) => f.key === 'tag')?.options ?? [];

const fmt = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(2));

const Enemies: Page = () => (
	<div style={base}>
		<Head
			kicker="03 · enemies"
			title="four bodies, four records"
			lede="Data, not code: the sim derives hp, speed, leak and bounty from each record; the renderer draws the authored hitbox. The dashed amber outline is that hitbox — the same path both read."
		/>
		<div style={{ marginTop: 24, flex: 1, minHeight: 0 }}>
			<Frame tag="ARTIFACT 03 — THE ENEMY TABLE">
				<div style={{ padding: '18px 22px', height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 14 }}>
					<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, flex: 1, minHeight: 0 }}>
						{content.enemies.map((e) => (
							<div
								key={e.id}
								style={{
									border: `1px solid ${C.ring}`,
									borderRadius: 'var(--osd-radius)',
									background: C.surface,
									padding: 16,
									display: 'flex',
									flexDirection: 'column',
									minWidth: 0,
								}}
							>
								<svg viewBox="-60 -60 120 120" style={{ width: '100%', height: 150, display: 'block' }} aria-hidden>
									<circle cx={0} cy={0} r={52} fill="none" stroke={C.ring} strokeDasharray="3 5" />
									<Glyph name={e.glyph as GlyphName} scale={0.95} />
									<path d={e.hitbox} fill="none" stroke={C.amberDeep} strokeWidth={1.4} strokeDasharray="3 4" />
								</svg>
								<div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 10 }}>
									<span style={{ fontFamily: DISPLAY, fontSize: 27, fontWeight: 600 }}>{e.name}</span>
									<span style={{ fontFamily: MONO, fontSize: 12, color: 'var(--osd-accent)', marginLeft: 'auto' }}>{e.points} pt</span>
								</div>
								<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginTop: 10 }}>
									{(
										[
											['hp', fmt(e.hp)],
											['speed', fmt(e.speed)],
											['leak', fmt(e.leak)],
											['bounty', fmt(e.bounty)],
										] as const
									).map(([k, v]) => (
										<div key={k} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 5 }}>
											<div style={{ fontFamily: MONO, fontSize: 9, color: C.muted, letterSpacing: '0.1em' }}>{k}</div>
											<div style={{ fontFamily: MONO, fontSize: 16, color: C.ivory }}>{v}</div>
										</div>
									))}
								</div>
								<div style={{ fontFamily: MONO, fontSize: 10.5, color: 'var(--osd-accent)', marginTop: 10, letterSpacing: '0.04em' }}>
									{e.tags.join(' · ')}
								</div>
								<div style={{ fontFamily: MONO, fontSize: 11, lineHeight: 1.4, color: C.muted, marginTop: 6 }}>{e.note}</div>
							</div>
						))}
					</div>
					<div
						style={{
							borderTop: `1px solid ${C.ring}`,
							paddingTop: 10,
							display: 'flex',
							justifyContent: 'space-between',
							alignItems: 'baseline',
							gap: 20,
						}}
					>
						<span style={{ ...monoStyle, fontSize: 12, color: C.muted }}>
							<Claim kind="settled" />the tag axis, exactly as value.target_tag binds it:{' '}
							<span style={{ color: 'var(--osd-accent)' }}>{tagOptions.join(' · ')}</span>
						</span>
						<span style={{ ...monoStyle, fontSize: 12, color: C.muted }}>
							how the body approaches · what resists it
						</span>
					</div>
				</div>
			</Frame>
		</div>
		<Footer />
	</div>
);

export default Enemies;
