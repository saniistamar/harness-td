import { C, DISPLAY, MONO, labelStyle, monoStyle } from '../theme';

type Slot = {
	name?: string;
	profile?: string;
};

type WaveLaneProps = {
	budget: number;
	slots: Slot[];
	spent?: number;
	cadence?: number;
	compact?: boolean;
};

// One wave lane: one mark per spawn slot. The lane is the new dial: the
// arena reads it as bearings on the spawn ring, the board as a track, the
// journal as an unrolled ruler.
export default function WaveLane({
	budget,
	slots,
	spent = 0,
	cadence = 5,
	compact = false,
}: WaveLaneProps) {
	const spentCount = Math.min(spent, slots.length);
	return (
		<div style={{ display: 'flex', flexDirection: 'column', gap: compact ? 7 : 12 }}>
			<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
				<span style={{ ...labelStyle, fontSize: compact ? 10 : 12 }}>wave lane</span>
				<span style={{ ...monoStyle, fontSize: compact ? 10 : 12, color: C.muted }}>
					{budget} points · {slots.length} slots · every {cadence}s
				</span>
			</div>
			<div style={{ display: 'flex', gap: compact ? 4 : 7 }}>
				{slots.map((slot, i) => {
					const done = i < spentCount;
					const next = i === spentCount;
					return (
						<div
							key={i}
							style={{
								flex: 1,
								minWidth: 0,
								border: `1px solid ${next ? 'var(--osd-accent)' : C.ring}`,
								borderRadius: 'var(--osd-radius)',
								background: done ? C.surface : next ? C.node : 'transparent',
								padding: compact ? '5px 6px' : '9px 10px',
								display: 'flex',
								flexDirection: 'column',
								gap: 4,
								minHeight: compact ? 32 : 62,
								boxSizing: 'border-box',
							}}
						>
							<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 }}>
								<span style={{ fontFamily: MONO, fontSize: compact ? 9 : 11, color: done ? 'var(--osd-accent)' : C.muted }}>
									{String(i + 1).padStart(2, '0')}
								</span>
								<span style={{ fontFamily: MONO, fontSize: compact ? 8 : 9, color: C.muted }}>
									{next ? 'next' : done ? 'spent' : '—'}
								</span>
							</div>
							{compact ? null : (
								<>
									<div style={{ fontFamily: DISPLAY, fontSize: 18, fontWeight: 600, lineHeight: 1.1 }}>
										{slot.name ?? (done ? 'squad' : 'open')}
									</div>
									<div style={{ fontFamily: MONO, fontSize: 9, color: C.muted }}>{slot.profile ?? '—'}</div>
								</>
							)}
						</div>
					);
				})}
			</div>
			<div style={{ display: 'flex', justifyContent: 'space-between', fontFamily: MONO, fontSize: compact ? 8 : 10, color: C.muted }}>
				<span>slot 0</span>
				<span>budget spent one slot at a time · the next squad stays hidden</span>
				<span>slot {slots.length}</span>
			</div>
		</div>
	);
}
