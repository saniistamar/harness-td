import { C, DISPLAY, MONO } from '../theme';

const PLATE = { fill: C.panel, stroke: C.ring, strokeWidth: 1, rx: 4 } as const;

const MARK = { fontSize: 10, letterSpacing: 2.4, fill: C.muted, fontFamily: MONO } as const;

// The seat as a section drawing: the human at the counter, the agent at the
// shell, the door in the wall, the world beyond. The agent's only channel is
// htdctl — commands out, stamped text back — and the browser is the human's
// separate read-only client to the same frontman.
export default function SeatDiagram() {
	return (
		<svg viewBox='0 0 1180 600' style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden>
			<defs>
				<marker id='seat-ivory' viewBox='0 0 8 8' refX='7' refY='4' markerWidth='7' markerHeight='7' orient='auto'>
					<path d='M0 0 L8 4 L0 8 z' fill={C.ivory} />
				</marker>
				<marker id='seat-muted' viewBox='0 0 8 8' refX='7' refY='4' markerWidth='7' markerHeight='7' orient='auto'>
					<path d='M0 0 L8 4 L0 8 z' fill={C.muted} />
				</marker>
				<marker id='seat-accent' viewBox='0 0 8 8' refX='7' refY='4' markerWidth='7' markerHeight='7' orient='auto'>
					<path d='M0 0 L8 4 L0 8 z' fill='var(--osd-accent)' />
				</marker>
			</defs>

			{/* plates */}
			<rect x={0} y={70} width={260} height={270} {...PLATE} />
			<rect x={330} y={70} width={280} height={270} {...PLATE} />
			<rect x={690} y={70} width={110} height={270} {...PLATE} />
			<rect x={870} y={70} width={310} height={270} {...PLATE} />

			{/* the seat */}
			<text x={18} y={100} {...MARK}>THE SEAT</text>
			<text x={18} y={140} fill={C.ivory} fontFamily={DISPLAY} fontSize={30} fontWeight={700}>human</text>
			<text x={18} y={168} fill={C.muted} fontFamily='Saira, system-ui, sans-serif' fontSize={15}>keeps the harness</text>
			<text x={18} y={204} fill={C.ivory} fontFamily={MONO} fontSize={12}>SYSTEM.md</text>
			<text x={18} y={226} fill={C.ivory} fontFamily={MONO} fontSize={12}>skills/</text>
			<text x={18} y={248} fill='var(--osd-accent)' fontFamily={MONO} fontSize={12}>words</text>

			{/* the player */}
			<text x={348} y={100} {...MARK}>THE PLAYER</text>
			<text x={348} y={140} fill={C.ivory} fontFamily={DISPLAY} fontSize={30} fontWeight={700}>agent</text>
			<text x={348} y={168} fill={C.muted} fontFamily='Saira, system-ui, sans-serif' fontSize={15}>reads and acts</text>
			<text x={348} y={204} fill={C.ivory} fontFamily={MONO} fontSize={12}>› htdctl state</text>
			<text x={348} y={226} fill={C.ivory} fontFamily={MONO} fontSize={12}>› htdctl load 1 g.json</text>
			<text x={348} y={248} fill={C.muted} fontFamily={MONO} fontSize={12}>a shell, nothing else</text>

			{/* the door */}
			<text x={706} y={100} {...MARK}>THE DOOR</text>
			<text x={706} y={128} fill={C.ivory} fontFamily={DISPLAY} fontSize={24} fontWeight={700}>htdctl</text>
			<text x={706} y={152} fill={C.muted} fontFamily={MONO} fontSize={11}>cli + daemon</text>
			<text x={706} y={170} fill={C.muted} fontFamily={MONO} fontSize={11}>ten verbs</text>

			{/* the world */}
			<text x={888} y={100} {...MARK}>THE WORLD</text>
			<text x={888} y={140} fill={C.ivory} fontFamily={DISPLAY} fontSize={28} fontWeight={700}>harness-td</text>
			<circle cx={1025} cy={222} r={38} fill='none' stroke={C.ivory} strokeWidth={1.5} />
			<circle cx={1025} cy={222} r={46} fill='none' stroke='var(--osd-accent)' strokeWidth={4} strokeDasharray='217 72' strokeDashoffset={-34} />
			<path d='M1025 184 L1025 260 M987 222 L1063 222' stroke={C.ring} strokeWidth={1} />
			<circle cx={1025} cy={222} r={3} fill={C.ivory} />
			<text x={888} y={300} fill={C.muted} fontFamily={MONO} fontSize={11}>wave 05 · 20 hz</text>
			<text x={888} y={318} fill={C.muted} fontFamily={MONO} fontSize={11}>server-authoritative</text>

			{/* the wall and its one gate */}
			<path d='M835 30 L835 178' stroke={C.ring} strokeWidth={1} strokeDasharray='3 5' />
			<path d='M835 262 L835 430' stroke={C.ring} strokeWidth={1} strokeDasharray='3 5' />
			<text x={835} y={22} fill={C.muted} fontFamily={MONO} fontSize={10} letterSpacing={1.4} textAnchor='middle'>FRONTMAN · /STDB/</text>

			{/* the human speaks */}
			<path d='M260 190 L322 190' stroke={C.ivory} strokeWidth={1} markerEnd='url(#seat-ivory)' />
			<text x={291} y={180} fill={C.muted} fontFamily={MONO} fontSize={9} letterSpacing={1.4} textAnchor='middle'>WORDS</text>

			{/* commands out, through the door and the wall */}
			<path d='M610 190 L682 190' stroke={C.muted} strokeWidth={1} markerEnd='url(#seat-muted)' />
			<text x={646} y={180} fill={C.muted} fontFamily={MONO} fontSize={9} letterSpacing={1.4} textAnchor='middle'>COMMANDS</text>
			<path d='M800 190 L862 190' stroke={C.muted} strokeWidth={1} markerEnd='url(#seat-muted)' />

			{/* the world's answer comes back through the same door */}
			<path d='M870 250 L808 250' stroke='var(--osd-accent)' strokeWidth={1} markerEnd='url(#seat-accent)' />
			<path d='M690 250 L618 250' stroke='var(--osd-accent)' strokeWidth={1} markerEnd='url(#seat-accent)' />
			<text x={646} y={272} fill='var(--osd-accent)' fontFamily={MONO} fontSize={9} letterSpacing={1.4} textAnchor='middle'>TEXT · ROWS</text>

			{/* the human's separate read: the browser, on the frontman */}
			<path d='M835 430 L835 470 L130 470 L130 348' fill='none' stroke={C.ring} strokeWidth={1} strokeDasharray='4 6' markerEnd='url(#seat-muted)' />
			<text x={482} y={462} fill={C.muted} fontFamily={MONO} fontSize={10} letterSpacing={1.4} textAnchor='middle'>THE BROWSER · WATCH ONLY</text>

			<text x={590} y={588} fill={C.muted} fontFamily={MONO} fontSize={12} letterSpacing={1} textAnchor='middle'>
				the human never reaches the world · the agent never reaches the browser
			</text>
		</svg>
	);
}
