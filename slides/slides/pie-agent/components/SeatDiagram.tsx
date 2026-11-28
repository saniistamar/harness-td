import { C, DISPLAY, MONO } from '../theme';

const PLATE = { fill: C.panel, stroke: C.ring, strokeWidth: 1, rx: 4 } as const;

const MARK = { fontSize: 10, letterSpacing: 2.4, fill: C.muted, fontFamily: MONO } as const;

// The seat as a section drawing: the human at the counter, the agent at the
// shell, the door in the wall, the world beyond. The only surfaces are the
// harness (words and files) and the terminal (commands and text).
export default function SeatDiagram() {
	return (
		<svg viewBox="0 0 1180 600" style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden>
			<defs>
				<marker id="seat-ivory" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
					<path d="M0 0 L8 4 L0 8 z" fill={C.ivory} />
				</marker>
				<marker id="seat-muted" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
					<path d="M0 0 L8 4 L0 8 z" fill={C.muted} />
				</marker>
				<marker id="seat-accent" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
					<path d="M0 0 L8 4 L0 8 z" fill="var(--osd-accent)" />
				</marker>
			</defs>

			{/* plates */}
			<rect x={0} y={70} width={270} height={270} {...PLATE} />
			<rect x={340} y={70} width={290} height={270} {...PLATE} />
			<rect x={700} y={70} width={120} height={270} {...PLATE} />
			<rect x={890} y={70} width={290} height={270} {...PLATE} />

			{/* the seat */}
			<text x={18} y={100} {...MARK}>THE SEAT</text>
			<text x={18} y={140} fill={C.ivory} fontFamily={DISPLAY} fontSize={30} fontWeight={700}>human</text>
			<text x={18} y={168} fill={C.muted} fontFamily='Saira, system-ui, sans-serif' fontSize={15}>keeps the harness</text>
			<text x={18} y={204} fill={C.ivory} fontFamily={MONO} fontSize={12}>SYSTEM.md</text>
			<text x={18} y={226} fill={C.ivory} fontFamily={MONO} fontSize={12}>skills/</text>
			<text x={18} y={248} fill='var(--osd-accent)' fontFamily={MONO} fontSize={12}>words</text>

			{/* the player */}
			<text x={358} y={100} {...MARK}>THE PLAYER</text>
			<text x={358} y={140} fill={C.ivory} fontFamily={DISPLAY} fontSize={30} fontWeight={700}>agent</text>
			<text x={358} y={168} fill={C.muted} fontFamily='Saira, system-ui, sans-serif' fontSize={15}>reads and acts</text>
			<text x={358} y={204} fill={C.ivory} fontFamily={MONO} fontSize={12}>› htdctl state</text>
			<text x={358} y={226} fill={C.ivory} fontFamily={MONO} fontSize={12}>› htdctl load 1 g.json</text>
			<text x={358} y={248} fill={C.muted} fontFamily={MONO} fontSize={12}>a shell, nothing else</text>

			{/* the door */}
			<text x={716} y={100} {...MARK}>THE DOOR</text>
			<text x={716} y={138} fill={C.ivory} fontFamily={DISPLAY} fontSize={24} fontWeight={700}>htdctl</text>
			<text x={716} y={166} fill={C.muted} fontFamily={MONO} fontSize={11}>cli + daemon</text>
			<text x={716} y={188} fill={C.muted} fontFamily={MONO} fontSize={11}>ten verbs</text>

			{/* the world */}
			<text x={908} y={100} {...MARK}>THE WORLD</text>
			<text x={908} y={140} fill={C.ivory} fontFamily={DISPLAY} fontSize={28} fontWeight={700}>harness-td</text>
			<circle cx={1035} cy={222} r={38} fill='none' stroke={C.ivory} strokeWidth={1.5} />
			<circle cx={1035} cy={222} r={46} fill='none' stroke='var(--osd-accent)' strokeWidth={4} strokeDasharray='217 72' strokeDashoffset={-34} />
			<path d={`M1035 184 L1035 260 M997 222 L1073 222`} stroke={C.ring} strokeWidth={1} />
			<circle cx={1035} cy={222} r={3} fill={C.ivory} />
			<text x={908} y={300} fill={C.muted} fontFamily={MONO} fontSize={11}>wave 05 · 20 hz</text>
			<text x={908} y={318} fill={C.muted} fontFamily={MONO} fontSize={11}>server-authoritative</text>

			{/* the wall and its one gate */}
			<path d={`M855 30 L855 188`} stroke={C.ring} strokeWidth={1} strokeDasharray='3 5' />
			<path d={`M855 222 L855 430`} stroke={C.ring} strokeWidth={1} strokeDasharray='3 5' />
			<text x={855} y={22} fill={C.muted} fontFamily={MONO} fontSize={10} letterSpacing={1.4} textAnchor='middle'>FRONTMAN · /STDB/</text>

			{/* forward channels */}
			<path d='M270 200 L332 200' stroke={C.ivory} strokeWidth={1} markerEnd='url(#seat-ivory)' />
			<text x={305} y={190} fill={C.muted} fontFamily={MONO} fontSize={10} letterSpacing={1.4} textAnchor='middle'>WORDS</text>
			<path d='M630 200 L692 200' stroke={C.muted} strokeWidth={1} markerEnd='url(#seat-muted)' />
			<text x={661} y={190} fill={C.muted} fontFamily={MONO} fontSize={10} letterSpacing={1.4} textAnchor='middle'>COMMANDS</text>
			<path d='M820 205 L882 205' stroke={C.muted} strokeWidth={1} markerEnd='url(#seat-muted)' />

			{/* the world's return */}
			<path d='M1000 340 L1000 470 L485 470 L485 348' fill='none' stroke='var(--osd-accent)' strokeWidth={1} markerEnd='url(#seat-accent)' />
			<text x={742} y={462} fill='var(--osd-accent)' fontFamily={MONO} fontSize={10} letterSpacing={1.4} textAnchor='middle'>TEXT · ROWS · JOURNAL</text>

			{/* the watch */}
			<path d='M925 340 L925 545 L140 545 L140 348' fill='none' stroke={C.ring} strokeWidth={1} strokeDasharray='4 6' markerEnd='url(#seat-muted)' />
			<text x={532} y={537} fill={C.muted} fontFamily={MONO} fontSize={10} letterSpacing={1.4} textAnchor='middle'>THE BROWSER · WATCH ONLY</text>

			<text x={590} y={588} fill={C.muted} fontFamily={MONO} fontSize={12} letterSpacing={1} textAnchor='middle'>
				the human never reaches the world · the agent never reaches the browser
			</text>
		</svg>
	);
}
