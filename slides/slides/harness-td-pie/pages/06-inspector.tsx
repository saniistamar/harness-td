import type { Page } from '@open-slide/core';
import Claim from '../components/Claim';
import Footer from '../components/Footer';
import Frame from '../components/Frame';
import Head from '../components/Head';
import Margin from '../components/Margin';
import { ModuleMark } from '../components/Board';
import Spread from '../components/Spread';
import { C, DISPLAY, MONO, base, labelStyle, monoStyle } from '../theme';

function Node({ x, y, kind, title, cost }: { x: number; y: number; kind: 'flow' | 'value' | 'weapon'; title: string; cost: string }) {
	return (
		<g>
			<rect x={x} y={y} width={230} height={82} rx={4} fill={C.surface} stroke={C.ring} />
			<rect x={x} y={y} width={230} height={23} rx={4} fill={kind === 'flow' ? C.flowHeader : kind === 'weapon' ? C.amberDim : C.valueHeader} />
			<text x={x + 10} y={y + 16} fill={C.ivory} fontFamily={MONO} fontSize={9} letterSpacing={1.6}>
				{kind.toUpperCase()}
			</text>
			<text x={x + 220} y={y + 16} textAnchor="end" fill="var(--osd-accent)" fontFamily={MONO} fontSize={9}>
				{cost}
			</text>
			<text x={x + 10} y={y + 54} fill={C.ivory} fontFamily={DISPLAY} fontSize={21} fontWeight={600}>
				{title}
			</text>
			<circle cx={x - 5} cy={y + 42} r={5} fill={C.ground} stroke={C.ivory} strokeWidth={2} />
			<circle cx={x + 235} cy={y + 42} r={5} fill={C.ground} stroke={C.ivory} strokeWidth={2} />
			<text x={x - 14} y={y + 46} textAnchor="end" fill={C.muted} fontFamily={MONO} fontSize={8}>in</text>
			<text x={x + 245} y={y + 46} fill={C.muted} fontFamily={MONO} fontSize={8}>out</text>
		</g>
	);
}

const LEDGER = [
	['energy', '28e / 30e'],
	['ticks / shot', '50'],
	['bytes used', '41,204 / 65,536'],
	['diff vs running', 'rotate retyped · +3 nodes'],
] as const;

const MODULES = [
	['guard', 'LIVE', 'live', '4e'],
	['sentry', 'LIVE', 'live', '19e'],
	['spinner', 'STAGED', 'staged', '5e'],
	['—', 'EMPTY', 'empty', '—'],
] as const;

const TRACE = [
	{ slot: 's01', module: 'sentry', result: 'load refused', note: 'E_ENERGY · 26e / 24e · guard still live', danger: true },
	{ slot: 's02', module: 'sentry', result: 'load accepted', note: 'world 23e · weapon input wired', danger: false },
	{ slot: 's03', module: '—', result: 'purchase · energy III', note: '−105c · cap 24 → 30', danger: false },
] as const;

const Inspector: Page = () => (
	<div style={base}>
		<Head
			kicker="05 · the inspector screen"
			title="the read-only canvas"
			lede="No editor, no gate, no controls. The canvas renders the program in force; the inspector reads energy, the weapon wiring and the journal."
		/>
		<Spread
			frame={
				<Frame tag="SCREEN 02 — THE CANVAS">
					<div style={{ height: '100%', boxSizing: 'border-box', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
						<div
							style={{
								border: `1px solid ${C.ring}`,
								background: C.surface,
								padding: '6px 12px',
								display: 'flex',
								justifyContent: 'space-between',
								fontFamily: MONO,
								fontSize: 10,
								color: C.muted,
							}}
						>
							<span>world · harness-td</span>
							<span>w05 · 60 points · 3/5 slots · cooldown 2 s</span>
							<span>energy · 28/30</span>
							<span style={{ color: 'var(--osd-accent)' }}>read-only · 20 Hz</span>
						</div>
						<div style={{ display: 'flex', gap: 8, flex: 1, minHeight: 0 }}>
							<div style={{ width: 208, display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
								<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: 9 }}>
									<div style={{ ...labelStyle, fontSize: 10 }}>modules</div>
									{MODULES.map(([name, state, mark, energy]) => (
										<div key={name} style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 6, fontFamily: MONO, fontSize: 10, color: C.muted }}>
											<ModuleMark state={mark} size={9} />
											<span style={{ flex: 1 }}>{name}</span>
											<span style={{ color: 'var(--osd-accent)' }}>{energy}</span>
											<span>{state}</span>
										</div>
									))}
								</div>
								<div style={{ border: `1px solid ${C.ring}`, background: C.node, padding: 9 }}>
									<div style={{ ...labelStyle, fontSize: 10 }}>energy · shared pool</div>
									<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 6 }}>
										<span style={{ fontFamily: DISPLAY, fontSize: 28, fontWeight: 700, color: 'var(--osd-accent)' }}>28</span>
										<span style={{ fontFamily: MONO, fontSize: 10, color: C.muted }}>cap 30</span>
									</div>
									<div style={{ display: 'flex', gap: 3, marginTop: 6 }}>
										{Array.from({ length: 30 }, (_, i) => (
											<span key={i} style={{ flex: 1, height: 8, background: i < 28 ? 'var(--osd-accent)' : C.ringFaint }} />
										))}
									</div>
									<div style={{ ...monoStyle, fontSize: 9, color: C.muted, marginTop: 6 }}>live 23e · reserved 5e · headroom 2e</div>
								</div>
								<div style={{ flex: 1 }} />
								<div style={{ border: `1px solid var(--osd-accent)`, background: C.surface, padding: 9, ...monoStyle, fontSize: 10, color: C.muted }}>
									<Claim kind="proposed" />steering lives outside this screen
								</div>
							</div>
							<div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
								<div style={{ flex: 1, minHeight: 0, border: `1px solid ${C.ring}`, background: C.node }}>
									<svg viewBox="0 0 980 430" style={{ width: '100%', height: '100%' }} aria-hidden>
										<path d="M265 72 L285 72 M515 72 L535 72" stroke={C.ivory} strokeWidth={2} fill="none" />
										<path d="M400 150 L400 250" stroke={C.amberDeep} strokeWidth={2} strokeDasharray="6 6" fill="none" />
										<path d="M630 150 L630 250" stroke="var(--osd-accent)" strokeWidth={2.5} fill="none" />
										<path d="M400 330 L400 360 L630 360 L630 330" stroke={C.amberDeep} strokeWidth={2.5} fill="none" />
										<text x={642} y={204} fill="var(--osd-accent)" fontFamily={MONO} fontSize={8}>captured cone</text>
										<Node x={35} y={30} kind="flow" title="decide" cost="40t · 2e" />
										<Node x={285} y={30} kind="flow" title="rotate" cost="6t · 1e" />
										<Node x={535} y={30} kind="flow" title="fire" cost="4t · 1e" />
										<Node x={285} y={250} kind="value" title="value.if" cost="2e" />
										<Node x={535} y={250} kind="weapon" title="beam / shell" cost="7e / 6e" />
									</svg>
								</div>
								<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '6px 10px' }}>
									<div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 8, letterSpacing: '0.12em', color: C.muted }}>
										<span><Claim kind="proposed" />ledger</span>
										<span>sentry · w05</span>
									</div>
									<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8, marginTop: 4 }}>
										{LEDGER.map(([k, v]) => (
											<div key={k} style={{ minWidth: 0 }}>
												<div style={{ fontFamily: MONO, fontSize: 8, color: C.muted }}>{k}</div>
												<div style={{ fontFamily: MONO, fontSize: 10, marginTop: 2, color: k === 'energy' ? 'var(--osd-accent)' : C.ivory }}>{v}</div>
											</div>
										))}
									</div>
								</div>
								<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: '7px 11px' }}>
									<div style={{ display: 'flex', justifyContent: 'space-between', ...monoStyle, fontSize: 10, color: C.muted }}>
										<span style={{ color: 'var(--osd-accent)' }}>SELECTED NODE · fire</span>
										<span><Claim kind="proposed" />details on select</span>
									</div>
									<div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 9, marginTop: 6 }}>
										{[['kind', 'flow'], ['cost', '4t · 1e'], ['input', 'weapon'], ['target mode', 'strongest'], ['output', 'shot']].map(([k, v]) => (
											<div key={k}>
												<div style={{ fontFamily: MONO, fontSize: 8, color: C.muted, letterSpacing: '0.1em' }}>{k.toUpperCase()}</div>
												<div style={{ fontFamily: DISPLAY, fontSize: 16 }}>{v}</div>
											</div>
										))}
									</div>
									<div style={{ ...monoStyle, fontSize: 9, color: 'var(--osd-accent)', marginTop: 5 }}>
										live frame · fire · weapon shell · branch: shield seen
									</div>
								</div>
								<div style={{ border: `1px solid ${C.ring}`, padding: '5px 10px', ...monoStyle, fontSize: 9, color: C.muted }}>
									wave lane · slot marks · read only
								</div>
							</div>
							<div style={{ width: 222, display: 'flex', flexDirection: 'column', gap: 8 }}>
								<div style={{ border: `1px solid ${C.ring}`, background: C.surface, padding: 9, flex: 1 }}>
									<div style={{ ...labelStyle, fontSize: 9 }}><Claim kind="proposed" />journal · latest · w05</div>
									{TRACE.map((entry) => (
										<div key={entry.slot} style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 6, marginTop: 6 }}>
											<div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: 8, color: C.muted }}>
												<span>{entry.slot}</span>
												<span>{entry.module}</span>
											</div>
											<div style={{ fontFamily: MONO, fontSize: 10, marginTop: 2, color: entry.danger ? C.danger : 'var(--osd-accent)' }}>{entry.result}</div>
											<div style={{ fontFamily: MONO, fontSize: 8, marginTop: 2, color: C.muted }}>{entry.note}</div>
										</div>
									))}
								</div>
								<div style={{ border: `1px solid ${C.ring}`, background: C.node, padding: 9, ...monoStyle, fontSize: 9, color: C.muted }}>
									the canvas is the editor core, mounted read-only. No arena, no write path.
								</div>
							</div>
						</div>
					</div>
				</Frame>
			}
		>
			<Margin kind="screen" cite="harness-td-pie · this spread">
				<Claim kind="proposed" />
				Strip, module roster, shared energy meter, canvas, ledger, details and journal replace the workspace.
				The live arena is the board screen, not this one.
			</Margin>
			<Margin kind="rule" cite="harness-td/014 D5; AGENTS.md § What this is">
				<Claim kind="settled" />Headless authoring is real. <Claim kind="proposed" />The canvas is a
				read-only mount of the editor core; the weapon input and energy badge are the new parts. No
				write control is drawn.
			</Margin>
		</Spread>
		<Footer />
	</div>
);

export default Inspector;
