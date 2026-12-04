import { validateVenue } from 'react-seatmap-kit/core';
import {
  addRow,
  addTier,
  allSeats,
  createBlankVenue,
  deleteSeats,
  deleteSection,
  deleteTier,
  duplicateRow,
  findRow,
  findSeat,
  measureRowCurve,
  measureSpacing,
  moveSeats,
  relabelRow,
  renumberRow,
  reshapeRow,
  setSeatFeature,
  setSeatTier,
  updateSeat,
} from './commands';
import { nextRowLabel, rowLetter } from './ids';
import { parseVenue } from './schema';
import { buildLanternHall } from '../seed/lanternHall';

const blank = () => createBlankVenue('Test Hall');

describe('addRow', () => {
  it('creates numbered seats with stable IDs and the next row letter', () => {
    const r1 = addRow(blank(), { sectionId: 'stalls', start: { x: 100, y: 200 }, end: { x: 230, y: 200 }, spacing: 26, priceTierId: 'standard' });
    expect(r1.rowId).toBe('stalls-a');
    expect(r1.seatIds).toEqual(['stalls-a-1', 'stalls-a-2', 'stalls-a-3', 'stalls-a-4', 'stalls-a-5', 'stalls-a-6']);
    const r2 = addRow(r1.venue, { sectionId: 'stalls', start: { x: 100, y: 240 }, end: { x: 230, y: 240 }, spacing: 26, priceTierId: 'standard' });
    expect(findRow(r2.venue, r2.rowId)!.row.label).toBe('B');
    expect(validateVenue(r2.venue).ok).toBe(true);
  });

  it('numbers from house left whichever way the row was dragged', () => {
    const r = addRow(blank(), { sectionId: 'stalls', start: { x: 300, y: 200 }, end: { x: 100, y: 200 }, spacing: 50, priceTierId: 'standard' });
    const seats = findRow(r.venue, r.rowId)!.row.seats;
    expect(seats[0]!.x).toBe(100);
    expect(seats[0]!.label).toBe('1');
  });

  it('never reuses an existing ID', () => {
    let v = blank();
    v = addRow(v, { sectionId: 'stalls', label: 'A', start: { x: 0, y: 0 }, end: { x: 52, y: 0 }, spacing: 26, priceTierId: 'standard' }).venue;
    const again = addRow(v, { sectionId: 'stalls', label: 'A', start: { x: 0, y: 40 }, end: { x: 52, y: 40 }, spacing: 26, priceTierId: 'standard' });
    expect(again.rowId).toBe('stalls-a~2');
    expect(parseVenue(again.venue).ok).toBe(true);
  });
});

describe('seat edits', () => {
  const venue = buildLanternHall();

  it('moves only the given seats and shares untouched sections', () => {
    const next = moveSeats(venue, ['stalls-a-1'], 5, -3);
    const before = findSeat(venue, 'stalls-a-1')!.seat;
    expect(findSeat(next, 'stalls-a-1')!.seat).toMatchObject({ x: before.x + 5, y: before.y - 3 });
    expect(next.sections[1]).toBe(venue.sections[1]);
  });

  it('relabels a seat without changing its ID', () => {
    const next = updateSeat(venue, 'stalls-a-3', { label: '3A' });
    expect(findSeat(next, 'stalls-a-3')!.seat.label).toBe('3A');
  });

  it('ignores a blank label', () => {
    const next = updateSeat(venue, 'stalls-a-3', { label: '  ' });
    expect(findSeat(next, 'stalls-a-3')!.seat.label).toBe('3');
  });

  it('toggles features and drops an empty features array', () => {
    const on = setSeatFeature(venue, ['stalls-c-5'], 'wheelchair', true);
    expect(findSeat(on, 'stalls-c-5')!.seat.features).toEqual(['wheelchair']);
    const off = setSeatFeature(on, ['stalls-c-5'], 'wheelchair', false);
    expect(findSeat(off, 'stalls-c-5')!.seat).not.toHaveProperty('features');
  });

  it('assigns a tier in bulk', () => {
    const ids = findRow(venue, 'stalls-b')!.row.seats.map((s) => s.id);
    const next = setSeatTier(venue, ids, 'value');
    expect(new Set(findRow(next, 'stalls-b')!.row.seats.map((s) => s.priceTierId))).toEqual(new Set(['value']));
  });

  it('deletes seats and removes rows left empty', () => {
    const ids = findRow(venue, 'boxes-l')!.row.seats.map((s) => s.id);
    const next = deleteSeats(venue, ids);
    expect(findRow(next, 'boxes-l')).toBeUndefined();
  });
});

describe('row edits', () => {
  const venue = buildLanternHall();

  it('reshapes a row: same seats, IDs, labels and tiers, new curve', () => {
    const before = findRow(venue, 'stalls-e')!.row;
    const next = reshapeRow(venue, 'stalls-e', { curve: 0 });
    const after = findRow(next, 'stalls-e')!.row;
    expect(after.seats.map((s) => [s.id, s.label, s.priceTierId])).toEqual(before.seats.map((s) => [s.id, s.label, s.priceTierId]));
    expect(measureRowCurve(after)).toBeCloseTo(0, 0);
    expect(after.seats[0]).toMatchObject({ x: before.seats[0]!.x, y: before.seats[0]!.y });
  });

  it('respaces a row around its centre', () => {
    const next = reshapeRow(venue, 'stalls-e', { spacing: 34 });
    expect(measureSpacing(findRow(next, 'stalls-e')!.row)).toBeCloseTo(34, 0);
  });

  it('renumbers right to left and with odd numbers', () => {
    const rtl = renumberRow(venue, 'stalls-a', { reverse: true });
    const seats = findRow(rtl, 'stalls-a')!.row.seats;
    expect(seats[0]!.label).toBe(String(seats.length));
    const odd = renumberRow(venue, 'stalls-a', { start: 1, step: 2 });
    expect(findRow(odd, 'stalls-a')!.row.seats.slice(0, 3).map((s) => s.label)).toEqual(['1', '3', '5']);
  });

  it('renames a row but keeps seat IDs', () => {
    const next = relabelRow(venue, 'stalls-a', 'AA');
    const row = findRow(next, 'stalls-a')!.row;
    expect(row.label).toBe('AA');
    expect(row.seats[0]!.id).toBe('stalls-a-1');
  });

  it('duplicates a row with fresh IDs and the next letter', () => {
    const res = duplicateRow(venue, 'stalls-k', 0, 30);
    const row = findRow(res.venue, res.rowId)!.row;
    expect(row.label).toBe('L');
    expect(res.seatIds.every((id) => !findSeat(venue, id))).toBe(true);
    expect(parseVenue(res.venue).ok).toBe(true);
  });
});

describe('tiers and sections', () => {
  it('deleting a tier moves its seats to the fallback', () => {
    const venue = buildLanternHall();
    const next = deleteTier(venue, 'box', 'premium');
    expect(next.priceTiers.map((t) => t.id)).not.toContain('box');
    expect(allSeats(next).some((s) => s.priceTierId === 'box')).toBe(false);
    expect(validateVenue(next).ok).toBe(true);
  });

  it('refuses to delete the last tier or the last section', () => {
    const v = blank();
    expect(deleteTier(v, 'standard', 'standard')).toBe(v);
    expect(deleteSection(v, 'stalls')).toBe(v);
  });

  it('gives new tiers unique IDs', () => {
    const { venue, tierId } = addTier(blank(), { name: 'Standard', priceMinor: 100 });
    expect(tierId).toBe('standard~2');
    expect(venue.priceTiers).toHaveLength(2);
  });
});

describe('row letters', () => {
  it('goes A…Z then AA', () => {
    expect([0, 25, 26, 27, 51, 52].map(rowLetter)).toEqual(['A', 'Z', 'AA', 'AB', 'AZ', 'BA']);
  });
  it('continues after the highest letter in the section', () => {
    expect(nextRowLabel(buildLanternHall(), 'stalls')).toBe('L');
  });
});
