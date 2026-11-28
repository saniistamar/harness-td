import { C, MONO } from '../theme';

type Tone = 'rim' | 'faint' | 'ivory' | 'accent';

const COLS = 80;
const ROWS = 28;
const CX = 40;
const CY = 14;
const RX = 33;
const RY = 11;

const TONE: Record<Tone, string> = {
	rim: C.muted,
	faint: C.ring,
	ivory: C.ivory,
	accent: 'var(--osd-accent)',
};



const buildBoard = () => {
	const grid = Array.from({ length: ROWS }, () =>
		Array.from({ length: COLS }, () => ({ ch: ' ', tone: 'rim' as Tone })),
	);
	const put = (x: number, y: number, ch: string, tone: Tone) => {
		const cx = Math.round(x);
		const cy = Math.round(y);
		if (cx < 0 || cx >= COLS || cy < 0 || cy >= ROWS) return;
		grid[cy][cx] = { ch, tone };
	};
	const polar = (bearing: number, reach: number) => {
		const a = (bearing * Math.PI) / 180;
		return [CX + RX * reach * Math.cos(a), CY + RY * reach * Math.sin(a)] as const;
	};

	// The spawn rim, dotted like the arena's dashed ring; the keepout inside.
	for (let a = 0; a < 360; a += 5) {
		const r = (a * Math.PI) / 180;
		put(CX + RX * Math.cos(r), CY + RY * Math.sin(r), '·', 'rim');
	}
	for (let a = 0; a < 360; a += 12) {
		const r = (a * Math.PI) / 180;
		put(CX + 12 * Math.cos(r), CY + 3.9 * Math.sin(r), '·', 'faint');
	}
	// Four cardinal ticks on the rim.
	for (const bearing of [0, 90, 180, 270]) {
		const r = (bearing * Math.PI) / 180;
		put(CX + RX * Math.cos(r), CY + RY * Math.sin(r), '+', 'rim');
	}

	// The tower: an integrity ring around a single core mark. The pie is
	// the round rim; the terminal cannot draw its scallops.
	for (let a = 0; a < 360; a += 15) {
		const r = (a * Math.PI) / 180;
		put(CX + 4.5 * Math.cos(r), CY + 2.2 * Math.sin(r), '·', 'accent');
	}
	put(CX, CY, '◉', 'ivory');

	// Two modules on the keepout: filled live, hollow staged.
	put(CX + 12, CY, '■', 'ivory');
	put(CX + 12 * Math.cos((-38 * Math.PI) / 180), CY + 3.9 * Math.sin((-38 * Math.PI) / 180), '□', 'ivory');

	// Three arrivals at their bearings: triangle, fork, ring.
	put(...polar(205, 0.8), '▲', 'ivory');
	put(...polar(322, 0.74), 'Y', 'ivory');
	put(...polar(84, 0.82), 'O', 'ivory');

	// The approach: a dashed radial track at 158 degrees, pointing in.
	for (const reach of [0.92, 0.84, 0.76]) {
		put(...polar(158, reach), '-', 'accent');
	}
	put(...polar(158, 0.68), '>', 'accent');

	return grid;
};

const BOARD = buildBoard();

export function Arena({ fontSize = 14 }: { fontSize?: number }) {
	return (
		<pre
			style={{
				margin: 0,
				fontFamily: MONO,
				fontSize,
				lineHeight: `${fontSize * 1.25}px`,
				color: C.ivory,
				whiteSpace: 'pre',
				letterSpacing: 0,
			}}
		>
			{BOARD.map((row, j) => (
				<div key={j}>
					{row.map((cell, i) => (
						<span key={i} style={{ color: TONE[cell.tone] }}>
							{cell.ch}
						</span>
					))}
				</div>
			))}
		</pre>
	);
}

const COUNTERS: Array<[string, string, boolean]> = [
	['wave', '05', true],
	['budget', '60', false],
	['slots', '3/5', false],
	['stopwatch', '05:36', false],
	['integrity', '82', true],
	['credits', '76', false],
	['income', '+4/m', false],
	['energy', '18/24', false],
	['modules', '2/5', false],
	['kills', '41', false],
	['best', '05', false],
	['restarts', '1', false],
	['approach', '158°', false],
	['plan', 'hidden', false],
];

export function Readout() {
	return (
		<div style={{ width: 236, fontFamily: MONO }}>
			<div style={{ fontSize: 10, letterSpacing: '0.18em', textTransform: 'uppercase', color: C.muted, paddingBottom: 6 }}>
				state
			</div>
			{COUNTERS.map(([label, value, hot]) => (
				<div
					key={label}
					style={{
						display: 'flex',
						justifyContent: 'space-between',
						alignItems: 'baseline',
						borderTop: `1px solid ${C.ringFaint}`,
						padding: '3.5px 0',
					}}
				>
					<span style={{ fontSize: 10, letterSpacing: '0.14em', textTransform: 'uppercase', color: C.muted }}>{label}</span>
					<span style={{ fontSize: 16, color: hot ? 'var(--osd-accent)' : C.ivory }}>{value}</span>
				</div>
			))}
			<div style={{ fontSize: 10, letterSpacing: '0.18em', textTransform: 'uppercase', color: C.muted, marginTop: 12, paddingBottom: 5 }}>
				roster
			</div>
			<div style={{ fontSize: 12.5, lineHeight: '21px', color: C.ivory }}>
				<div>
					<span style={{ color: C.ivory }}>■</span> 1 live <span style={{ color: C.muted }}>sweeper</span>
				</div>
				<div>
					<span style={{ color: C.ivory }}>□</span> 2 staged <span style={{ color: C.muted }}>guard</span>
				</div>
			</div>
		</div>
	);
}
