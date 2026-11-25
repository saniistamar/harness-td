// P2 defect D2 fix: palette spawns must claim a FREE grid slot. The
// prototype's `60 + (n % 7) * 34` spacing collided nodes (170px wide on a
// 34px pitch) and buried pins under the next node. Slot allocation lives
// here as a pure function so it is testable without a DOM.

export const SLOT_ORIGIN = 24;
export const SLOT_COL_W = 190; // node width 170 + 20 gutter
export const SLOT_ROW_H = 150; // tallest node ≈ 114px + gutter

export function cellKey(col: number, row: number): string {
  return `${col},${row}`;
}

export function slotToXY(col: number, row: number): { x: number; y: number } {
  return { x: SLOT_ORIGIN + col * SLOT_COL_W, y: SLOT_ORIGIN + row * SLOT_ROW_H };
}

export function xyToCell(x: number, y: number): { col: number; row: number } {
  return {
    col: Math.round((x - SLOT_ORIGIN) / SLOT_COL_W),
    row: Math.round((y - SLOT_ORIGIN) / SLOT_ROW_H),
  };
}

/** The first unoccupied cell in column-major order (down, then right), with
 * a hard bound so a corrupt occupied set cannot loop forever. */
export function freeSlot(occupied: ReadonlySet<string>): { x: number; y: number; col: number; row: number } {
  const bound = 4096;
  for (let col = 0; col < bound; col++) {
    for (let row = 0; row < bound; row++) {
      if (!occupied.has(cellKey(col, row))) {
        return { ...slotToXY(col, row), col, row };
      }
    }
  }
  return { x: SLOT_ORIGIN, y: SLOT_ORIGIN, col: 0, row: 0 }; // unreachable at the bound
}
