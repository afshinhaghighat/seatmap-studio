import { distance, layoutRow, layoutSeats, measureCurve, rowLength, seatCountFor, snap } from './geometry';

describe('geometry', () => {
  it('fits seats on a straight row at the requested spacing', () => {
    const pts = layoutRow({ start: { x: 0, y: 100 }, end: { x: 260, y: 100 }, spacing: 26 });
    expect(pts).toHaveLength(11);
    expect(pts[0]).toEqual({ x: 0, y: 100 });
    expect(pts[10]).toEqual({ x: 260, y: 100 });
    for (let i = 1; i < pts.length; i++) expect(distance(pts[i - 1]!, pts[i]!)).toBeCloseTo(26, 5);
  });

  it('always places at least one seat', () => {
    expect(seatCountFor(0, 26)).toBe(1);
    expect(layoutRow({ start: { x: 5, y: 5 }, end: { x: 6, y: 5 }, spacing: 26 })).toHaveLength(1);
  });

  it('bows a positive curve away from a stage at the top (+y)', () => {
    const pts = layoutSeats({ x: 0, y: 0 }, { x: 200, y: 0 }, 5, 30);
    expect(pts[0]).toEqual({ x: 0, y: 0 });
    expect(pts[4]).toEqual({ x: 200, y: 0 });
    expect(pts[2]!.x).toBeCloseTo(100, 1);
    expect(pts[2]!.y).toBeCloseTo(30, 1);
  });

  it('spaces curved seats evenly along the arc', () => {
    const pts = layoutSeats({ x: 0, y: 0 }, { x: 300, y: 0 }, 7, 60);
    const gaps = pts.slice(1).map((p, i) => distance(pts[i]!, p));
    for (const g of gaps) expect(g).toBeCloseTo(gaps[0]!, 1);
  });

  it('is independent of drag direction', () => {
    const a = layoutSeats({ x: 0, y: 0 }, { x: 200, y: 0 }, 5, 30);
    const b = layoutSeats({ x: 200, y: 0 }, { x: 0, y: 0 }, 5, 30);
    expect(b.reverse()).toEqual(a);
  });

  it('measures the curve it laid out', () => {
    expect(measureCurve(layoutSeats({ x: 0, y: 0 }, { x: 240, y: 0 }, 9, 24))).toBeCloseTo(24, 0);
    expect(measureCurve(layoutSeats({ x: 0, y: 0 }, { x: 240, y: 0 }, 8, -18))).toBeCloseTo(-18, 0);
  });

  it('arc length grows with the bow', () => {
    expect(rowLength({ x: 0, y: 0 }, { x: 200, y: 0 }, 50)).toBeGreaterThan(200);
  });

  it('snaps to a grid and ignores a zero grid', () => {
    expect(snap(12.4, 5)).toBe(10);
    expect(snap(12.6, 5)).toBe(15);
    expect(snap(12.345, 0)).toBe(12.35);
  });
});
