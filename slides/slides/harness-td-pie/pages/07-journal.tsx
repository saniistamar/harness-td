import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle, proseStyle } from '../theme';

type Row = {
	slot: string;
	wall: string;
	voice: 'SYSTEM' | 'AGENT' | 'AI';
	text: string;
	cons?: string;
	danger?: boolean;
};

const ROWS: Row[] = [
	{ slot: 's00', wall: '21:03:12', voice: 'SYSTEM', text: 'wave 05 announced · 48 points · 4 slots · every 5 s' },
	{ slot: 's00', wall: '21:03:12', voice: 'AI', text: 'swarm line · 6 pt · exploited: single-target' },
	{ slot: 's01', wall: '21:03:18', voice: 'SYSTEM', text: 'load refused · sentry · E_ENERGY · 26e / 24e · guard still live', danger: true },
	{ slot: 's01', wall: '21:03:19', voice: 'AGENT', text: 'I cut the second beam; the shield wall needs a grenade branch.' },
	{ slot: 's02', wall: '21:03:24', voice: 'SYSTEM', text: 'load accepted · sentry · by player · 23e live · weapon input wired' },
	{ slot: 's02', wall: '21:03:24', voice: 'AI', text: 'shield wall · 22 pt · exploited: beam-heavy' },
	{ slot: 's03', wall: '21:03:30', voice: 'SYSTEM', text: 'leak · chaser · −5 integrity · 77 left', danger: true },
	{ slot: 's03', wall: '21:03:30', voice: 'AGENT', text: 'The front arc eats the beam. Switching to grenade next slot.' },
	{ slot: 's03', wall: '21:03:36', voice: 'SYSTEM', text: 'purchase · energy III · −420c · cap 24 → 30' },
	{ slot: 's03', wall: '21:03:44', voice: 'SYSTEM', text: 'tower death · wave-boundary snapshot restored · budget re-offered', danger: true },
	{ slot: 's00', wall: '21:03:45', voice: 'AGENT', text: 'Rebuilt from the last accepted graph; the second run starts here.' },
];

function Divider({ label }: { label: string }) {
	return (
		<div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '5px 0' }}>
			<span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.14em', color: 'var(--osd-accent)' }}>{label}</span>
			<span style={{ flex: 1, height: 1, background: C.ring }} />
		</div>
	);
}

const SLOTS = [0, 1, 2, 3];

function SlotRuler() {
	return (
		<div style={{ width: 64, flexShrink: 0, display: 'flex', flexDirection: 'column', borderRight: `1px solid ${C.ring}` }}>
			<div style={{ height: 14, paddingLeft: 8, fontFamily: MONO, fontSize: 7.5, letterSpacing: '0.1em', color: C.muted }}>LANE · 4</div>
			<div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
				<div style={{ position: 'absolute', left: 33, top: 0, height: '82%', width: 1, background: C.ring }} />
				<div style={{ position: 'absolute', left: 33, top: '82%', bottom: 0, borderLeft: `1px dashed ${C.ringFaint}` }} />
				{SLOTS.map((slot) => (
					<div key={slot} style={{ position: 'absolute', left: 0, top: `${(slot / 4) * 82}%`, display: 'flex', alignItems: 'center', transform: slot === 0 ? 'none' : 'translateY(-50%)' }}>
						<span style={{ width: slot === 0 ? 15 : 8, height: 1, background: slot === 0 ? C.muted : C.ring, marginLeft: slot === 0 ? 18 : 25 }} />
						<span style={{ marginLeft: 4, fontFamily: MONO, fontSize: 8, color: C.muted }}>{slot}</span>
					</div>
				))}
				<svg width={20} height={26} viewBox="0 0 20 26" style={{ position: 'absolute', left: 24, top: '82%', transform: 'translateY(-50%)' }} aria-hidden>
					<path d="M10 0 L2 8 L18 14 L10 22 L14 26" fill="none" stroke={C.danger} strokeWidth={1.5} />
				</svg>
				<div style={{ position: 'absolute', left: 42, top: '84%', fontFamily: MONO, fontSize: 8.5, color: 'var(--osd-accent)' }}>↓ 0</div>
			</div>
			<div style={{ borderTop: `1px solid ${C.ring}`, padding: '5px 0 4px 8px', fontFamily: MONO, fontSize: 8, lineHeight: 1.35, color: C.muted }}>
				<div>↩ slot 0</div>
				<div>restart #1</div>
			</div>
		</div>
	);
}

const VOICES = [
	['SYSTEM', 'module rows · load, refusal, purchase, death', 'var(--osd-accent)'],
	['AGENT', 'post_journal prose · short, attributable, capped', C.muted],
	['AI', 'the squad and why it was bought', 'var(--osd-accent)'],
] as const;

const Journal: Page = () => (
	<div style={base}>
		<Head
			kicker="06 · the journal screen"
			title="three voices, one lane"
			lede="The wave lane unrolled. System rows carry what the module measured; the wave AI says why it bought a squad; agent prose is posted on purpose. No transcript is read."
		/>
		<Spread
			frame={
				<Frame tag="SCREEN 03 — THE JOURNAL">
					<div style={{ height: '100%', boxSizing: 'border-box', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
						<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '6px 12px', display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 10, color: C.muted }}>
							<span>world · harness-td</span>
							<span>wave · 05</span>
							<span>budget · 48 · slots 2/4</span>
							<span style={{ color: 'var(--osd-accent)' }}>read-only</span>
						</div>
						<div style={{ display: 'flex', gap: 8, flex: 1, minHeight: 0 }}>
							<div style={{ flex: 1, minWidth: 0, border: `1px solid ${C.ring}`, background: C.surface, display: 'flex', minHeight: 0 }}>
								<SlotRuler />
								<div style={{ flex: 1, minWidth: 0, padding: '7px 12px', display: 'flex', flexDirection: 'column' }}>
									<div style={{ display: 'grid', gridTemplateColumns: '50px 70px 62px 1fr', gap: 9, fontFamily: MONO, fontSize: 8, letterSpacing: '0.12em', color: C.muted, paddingBottom: 4 }}>
										<span>slot</span>
										<span><Claim kind="proposed" />wall</span>
										<span>voice</span>
										<span>row · consequence</span>
									</div>
									<Divider label="WAVE 05 · ROLLED · 4 SLOTS" />
									<div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
										{ROWS.map((row, i) => {
										const agent = row.voice === 'AGENT';
										const ai = row.voice === 'AI';
										const danger = row.danger === true;
										return (
											<div key={`${row.slot}-${i}`}>
												{i === 10 ? <Divider label="WAVE 05 · RESTART #1 · SLOT 0" /> : null}
												<div style={{ display: 'grid', gridTemplateColumns: '50px 70px 62px 1fr', gap: 9, alignItems: 'baseline', padding: '8px 0', borderTop: `1px solid ${C.ring}` }}>
													<span style={{ fontFamily: MONO, fontSize: 11, color: danger ? C.danger : C.muted }}>{row.slot}</span>
													<span style={{ fontFamily: MONO, fontSize: 9, color: C.muted }}>{row.wall}</span>
													<span style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.08em', color: ai ? 'var(--osd-accent)' : agent ? C.muted : danger ? C.danger : C.ivory }}>{row.voice}</span>
													<div style={{ minWidth: 0 }}>
														<div style={{ ...(agent ? proseStyle : monoStyle), fontSize: agent ? 14 : 12, color: danger ? C.danger : C.ivory }}>{row.text}</div>
														{row.cons ? <div style={{ fontFamily: MONO, fontSize: 9, color: C.muted, marginTop: 2 }}>→ {row.cons}</div> : null}
													</div>
												</div>
											</div>
										);
										})}
									</div>
									<div style={{ ...monoStyle, fontSize: 9, color: C.muted, borderTop: `1px solid ${C.ring}`, paddingTop: 5 }}>
										slot time is the world’s clock · wall time is the author’s, <Claim kind="proposed" />never the world’s
									</div>
								</div>
							</div>
							<div style={{ width: 204, display: 'flex', flexDirection: 'column', gap: 8 }}>
								<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: 9, flex: 1 }}>
									<div style={{ ...labelStyle, fontSize: 9 }}><Claim kind="proposed" />the voices</div>
									{VOICES.map(([voice, note, color]) => (
										<div key={voice} style={{ marginTop: 8 }}>
											<div style={{ fontFamily: MONO, fontSize: 10, color }}>{voice}</div>
											<div style={{ ...monoStyle, fontSize: 9, color: C.muted, marginTop: 2 }}>{note}</div>
										</div>
									))}
									<div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 8, paddingTop: 6, fontFamily: MONO, fontSize: 8.5, color: C.muted }}>
										<span style={{ color: C.danger }}>REFUSED</span> is a row state, not a voice
									</div>
									<div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 6, paddingTop: 6, fontFamily: MONO, fontSize: 8.5, color: C.muted }}>
										one mark per slot · the lane is the ruler
									</div>
								</div>
								<div style={{ border: `1px solid var(--osd-accent)`, background: C.surface, padding: 9, ...monoStyle, fontSize: 9, color: C.muted }}>
									<Claim kind="proposed" />opened from the inspector’s journal panel
								</div>
							</div>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="screen" cite="harness-td/012 D2; harness-td/014 D1">
				<Claim kind="proposed" />
				The screen is named journal. Mono rows are module facts, body rows are agent prose, and AI
				rows give the reason a squad was bought. Neither row type is a transcript excerpt.
			</Margin>
			<Margin kind="rule" cite="harness-td/012 D5; harness-td/014 D1">
				<Claim kind="proposed" />
				The slot lane is the dial, cropped as arena bearing, board track and journal ruler. The old fixed
				timer is out of the design.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Journal;
