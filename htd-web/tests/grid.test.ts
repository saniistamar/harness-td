import { describe, expect, it } from 'vitest';
import { freeSlot, cellKey, xyToCell, slotToXY, SLOT_COL_W, SLOT_ROW_H, SLOT_ORIGIN } from '../src/editor/grid';

describe('grid slots (P2 defect D2 fix)', () => {
  it('starts at the origin cell', () => {
    const s = freeSlot(new Set());
    expect(s.col).toBe(0);
    expect(s.row).toBe(0);
    expect([s.x, s.y]).toEqual([slotToXY(0, 0).x, slotToXY(0, 0).y]);
  });

  it('fills down a column then wraps right (W17: no below-fold column)', () => {
    let occupied = new Set<string>();
    const taken: string[] = [];
    for (let i = 0; i < 7; i++) {
      const s = freeSlot(occupied);
      taken.push(cellKey(s.col, s.row));
      occupied = new Set([...occupied, cellKey(s.col, s.row)]);
    }
    expect(taken).toEqual(['0,0', '0,1', '0,2', '0,3', '1,0', '1,1', '1,2']);
  });

  it('never returns an occupied cell over a long fill', () => {
    const occupied = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const s = freeSlot(occupied);
      const key = cellKey(s.col, s.row);
      expect(occupied.has(key)).toBe(false);
      occupied.add(key);
    }
    expect(occupied.size).toBe(60);
  });

  it('fills gaps freed by deletions', () => {
    const occupied = new Set([cellKey(0, 0), cellKey(0, 1)]);
    occupied.delete(cellKey(0, 0));
    const s = freeSlot(occupied);
    expect(s.col).toBe(0);
    expect(s.row).toBe(0);
  });

  it('round-trips coordinates through cells', () => {
    const s = freeSlot(new Set([cellKey(0, 0)]));
    const c = xyToCell(s.x, s.y);
    expect(c.col).toBe(s.col);
    expect(c.row).toBe(s.row);
    expect(slotToXY(c.col, c.row)).toEqual({ x: s.x, y: s.y });
  });

  it('keeps slot boxes disjoint: 170px nodes on a 190px pitch', () => {
    expect(SLOT_COL_W).toBeGreaterThan(170);
    expect(SLOT_ROW_H).toBeGreaterThanOrEqual(114 + 20);
    const a = slotToXY(0, 0);
    const b = slotToXY(1, 0);
    expect(b.x - a.x).toBeGreaterThanOrEqual(170 + 10);
    expect(SLOT_ORIGIN).toBeGreaterThanOrEqual(0);
  });
});
