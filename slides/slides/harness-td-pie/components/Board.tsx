import type { ModuleState } from './Pie';
import { C, DISPLAY, MONO } from '../theme';

type BoardProps = {
	wave: string;
	budget: string;
	budgetLeft: string;
	slots: string;
	cooldown?: number;
	clock: string;
	refilling?: number;
	integrity: string;
	credits: string;
	energy: string;
	modules: string;
	kills: string;
	highest: string;
	restarts: string;
	status?: string;
	mode?: string;
	records?: { journal: string; tree: string };
};

export function ModuleMark({ state, size = 10 }: { state: ModuleState; size?: number }) {
	if (state === 'empty') {
		return <span style={{ display: 'inline-block', width: size, height: 2, background: C.muted, flexShrink: 0 }} />;
	}
	return (
		<span
			style={{
				display: 'inline-block',
				width: size,
				height: size,
				boxSizing: 'border-box',
				flexShrink: 0,
				background: state === 'live' ? C.ivory : 'transparent',
				border: `1px ${state === 'refused' ? 'dashed' : 'solid'} ${state === 'refused' ? C.danger : C.ivory}`,
			}}
		/>
	);
}

const band = (value: string) => {
	const n = Number.parseInt(value, 10);
	if (Number.isNaN(n) || n > 50) return 'var(--osd-accent)';
	return n > 25 ? C.amberDeep : C.danger;
};

const Counter = ({ label, value, colour, bar }: { label: string; value: string; colour?: string; bar?: number }) => (
	<div style={{ borderTop: `1px solid ${C.ring}`, paddingTop: 5, minWidth: 0 }}>
		<div style={{ fontFamily: MONO, fontSize: 7.5, lineHeight: '9px', height: 18, letterSpacing: 0, color: C.muted, whiteSpace: 'nowrap' }}>{label}</div>
		<div style={{ fontFamily: DISPLAY, fontSize: 18, fontWeight: 700, lineHeight: 1.05, marginTop: 2, color: colour }}>{value}</div>
		{bar === undefined ? null : (
			<div style={{ height: 3, marginTop: 3, background: C.ringFaint }}>
				<div style={{ width: `${Math.max(0, Math.min(100, bar))}%`, height: '100%', background: colour }} />
			</div>
		)}
	</div>
);

const ROSTER: Array<[string, string, ModuleState]> = [
	['guard', 'LIVE', 'live'],
	['sentry', 'STAGED', 'staged'],
	['—', 'IDLE', 'empty'],
];

// The lane's default seat count when a slots prop is malformed — the
// authored w5 anchor carries 5.
const DEFAULT_SLOTS = 5;

export default function Board({
	wave,
	budget,
	budgetLeft,
	slots,
	cooldown = 2,
	clock,
	refilling = 1,
	integrity,
	credits,
	energy,
	modules,
	kills,
	highest,
	restarts,
	status = 'connected · 20 Hz',
	mode = 'read only · last wave 4/4',
	records = { journal: 'wave 4 clear · split 04:09', tree: 'energy II owned · 2 families unlocked' },
}: BoardProps) {
	const health = band(integrity);
	const [usedRaw, totalRaw] = slots.split('/');
	const used = Number.parseInt(usedRaw ?? '0', 10);
	const total = Number.parseInt(totalRaw ?? String(DEFAULT_SLOTS), 10);
	const count = Number.isFinite(total) ? total : DEFAULT_SLOTS;
	const cooling = Math.min(refilling, used);
	return (
		<div
			style={{
				height: '100%',
				boxSizing: 'border-box',
				border: `1px solid ${C.ring}`,
				borderRadius: 'var(--osd-radius)',
				background: C.panel,
				padding: 13,
				display: 'flex',
				flexDirection: 'column',
			}}
		>
			<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
				<span style={{ fontFamily: DISPLAY, fontSize: 18, fontWeight: 600, letterSpacing: '0.03em' }}>harness-td</span>
				<span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.16em', color: C.muted }}>BOARD</span>
			</div>
			<div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 9, paddingTop: 9 }}>
				<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
					<span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.16em', color: C.muted }}>WAVE</span>
					<span style={{ fontFamily: MONO, fontSize: 9, color: C.muted }}>
						budget <span style={{ color: 'var(--osd-accent)' }}>{budget}</span> · slots <span style={{ color: 'var(--osd-accent)' }}>{used}/{count}</span> · cooldown {cooldown}s / slot
					</span>
				</div>
				<div style={{ display: 'flex', gap: 3, marginTop: 7 }}>
					{Array.from({ length: count }, (_, i) => {
						const spent = i < used;
						const coolingMark = spent && i >= used - cooling;
						const ready = i === used;
						return (
							<span
								key={i}
								style={{
									flex: 1,
									height: 15,
									border: `1px solid ${ready ? 'var(--osd-accent)' : C.ring}`,
									background: spent ? (coolingMark ? C.ringFaint : 'var(--osd-accent)') : 'transparent',
									opacity: spent && !coolingMark ? 0.55 : 1,
								}}
							/>
						);
					})}
				</div>
				<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 5 }}>
					<span style={{ fontFamily: DISPLAY, fontSize: 36, fontWeight: 700, lineHeight: 1, color: 'var(--osd-accent)' }}>{wave}</span>
					<span style={{ fontFamily: DISPLAY, fontSize: 24, fontWeight: 700, lineHeight: 1, color: C.ivory }}>stopwatch {clock}</span>
				</div>
				<div style={{ fontFamily: MONO, fontSize: 8, color: C.muted, marginTop: 4, textAlign: 'right' }}>
					the marks say when a spawn can happen · never what
				</div>
			</div>
			<div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 7, marginTop: 10 }}>
				<Counter label="integrity" value={integrity} colour={health} bar={Number.parseInt(integrity, 10)} />
				<Counter label="credits" value={credits} />
				<Counter label="budget left" value={budgetLeft} />
				<Counter label="energy" value={energy} />
				<Counter label="modules" value={modules} />
				<Counter label="kills" value={kills} />
				<Counter label="highest" value={highest} />
				<Counter label="restarts" value={restarts} />
			</div>
			<div style={{ border: `1px solid ${C.ring}`, borderRadius: 'var(--osd-radius)', background: C.surface, color: C.muted, padding: '5px 9px', fontFamily: MONO, fontSize: 9, marginTop: 10 }}>
				<div>{status}</div>
				<div style={{ color: 'var(--osd-accent)', fontSize: 8.5, marginTop: 2 }}>spent slots refill {cooldown}s after their spawn · all ready at the boundary</div>
			</div>
			<div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 9, paddingTop: 7 }}>
				<div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.14em', color: C.muted }}>MODULES</div>
				{ROSTER.map(([name, state, mark]) => (
					<div key={name} style={{ display: 'flex', alignItems: 'center', gap: 7, fontFamily: MONO, fontSize: 10, color: C.muted, marginTop: 5 }}>
						<ModuleMark state={mark} />
						<span style={{ flex: 1 }}>{name}</span>
						<span>{state}</span>
					</div>
				))}
			</div>
			<div style={{ borderTop: `1px solid ${C.ring}`, marginTop: 9, paddingTop: 7 }}>
				<div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.14em', color: C.muted }}>RECORDS</div>
				<div style={{ border: `1px solid ${C.ring}`, borderRadius: 'var(--osd-radius)', background: C.node, padding: '6px 9px', marginTop: 6 }}>
					<div style={{ fontFamily: MONO, fontSize: 8, letterSpacing: '0.12em', color: C.muted }}>journal · latest</div>
					<div style={{ fontFamily: MONO, fontSize: 10, color: C.ivory, marginTop: 3 }}>{records.journal}</div>
				</div>
				<div style={{ border: `1px solid ${C.ring}`, borderRadius: 'var(--osd-radius)', background: C.node, padding: '6px 9px', marginTop: 6 }}>
					<div style={{ fontFamily: MONO, fontSize: 8, letterSpacing: '0.12em', color: C.muted }}>tree · branches</div>
					<div style={{ fontFamily: MONO, fontSize: 10, color: C.ivory, marginTop: 3 }}>{records.tree}</div>
				</div>
				<div style={{ border: `1px solid var(--osd-accent)`, borderRadius: 'var(--osd-radius)', padding: '6px 9px', marginTop: 6 }}>
					<div style={{ display: 'flex', gap: 6, fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.1em', color: 'var(--osd-accent)', textTransform: 'uppercase' }}>
						<span>inspector</span>
						<span style={{ color: C.muted }}>·</span>
						<span>journal</span>
						<span style={{ color: C.muted }}>·</span>
						<span>tech tree</span>
					</div>
					<div style={{ fontFamily: MONO, fontSize: 8.5, color: C.muted, marginTop: 3 }}>
						full screens from this column · escape returns to the board
					</div>
				</div>
			</div>
			<div style={{ flex: 1 }} />
			<div style={{ border: `1px solid ${C.ring}`, borderRadius: 'var(--osd-radius)', padding: '7px 11px', color: C.muted, fontFamily: MONO, fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', textAlign: 'center' }}>
				{mode}
			</div>
		</div>
	);
}
