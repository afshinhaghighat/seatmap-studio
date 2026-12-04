export interface Point {
  x: number;
  y: number;
}

export interface RowLayout {
  start: Point;
  end: Point;
  /** Centre-to-centre distance between neighbouring seats, in venue units. */
  spacing: number;
  /**
   * Bow of the row in venue units: the distance from the chord's midpoint to the
   * arc's midpoint. Positive bows towards +y (away from a stage at the top).
   */
  curve?: number;
}

const round = (n: number) => Math.round(n * 100) / 100 + 0; // + 0 turns -0 into 0

export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

export function snap(value: number, grid: number): number {
  if (!grid || grid <= 0) return round(value);
  return round(Math.round(value / grid) * grid);
}

export function snapPoint(p: Point, grid: number): Point {
  return { x: snap(p.x, grid), y: snap(p.y, grid) };
}

/** How many seats fit on a segment of `length` at `spacing`. Always at least one. */
export function seatCountFor(length: number, spacing: number): number {
  if (spacing <= 0) return 1;
  return Math.max(1, Math.floor(length / spacing + 0.5) + 1);
}

/**
 * Point on the arc through `start` and `end` whose sagitta is `curve`, at
 * parameter `t` in [0, 1] measured by angle (so seats are evenly spaced along
 * the arc, not along the chord).
 */
function arcPoint(start: Point, end: Point, curve: number, t: number): Point {
  const chord = distance(start, end);
  if (Math.abs(curve) < 1e-6 || chord < 1e-6) {
    return { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t };
  }
  const half = chord / 2;
  const s = curve;
  const radius = (half * half + s * s) / (2 * Math.abs(s));
  const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  // Unit normal to the chord, oriented so a positive curve bows towards +y.
  let nx = -(end.y - start.y) / chord;
  let ny = (end.x - start.x) / chord;
  if (ny < 0 || (ny === 0 && nx < 0)) {
    nx = -nx;
    ny = -ny;
  }
  const dir = Math.sign(s);
  // The centre sits on the opposite side of the bow.
  const centre = { x: mid.x - nx * dir * (radius - Math.abs(s)), y: mid.y - ny * dir * (radius - Math.abs(s)) };
  const a0 = Math.atan2(start.y - centre.y, start.x - centre.x);
  let a1 = Math.atan2(end.y - centre.y, end.x - centre.x);
  // Sweep through the bow's apex, which is the short way unless the bow exceeds a half circle.
  const apex = { x: mid.x + nx * s, y: mid.y + ny * s };
  const aApex = Math.atan2(apex.y - centre.y, apex.x - centre.x);
  const norm = (a: number) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const ccwTo = (from: number, to: number) => norm(to - from);
  if (ccwTo(a0, aApex) <= ccwTo(a0, a1)) {
    a1 = a0 + ccwTo(a0, a1);
  } else {
    a1 = a0 - ccwTo(a1, a0);
  }
  const a = a0 + (a1 - a0) * t;
  return { x: centre.x + radius * Math.cos(a), y: centre.y + radius * Math.sin(a) };
}

/** Approximate arc length of a bowed row. */
export function rowLength(start: Point, end: Point, curve = 0): number {
  if (Math.abs(curve) < 1e-6) return distance(start, end);
  let len = 0;
  let prev = start;
  for (let i = 1; i <= 32; i++) {
    const p = arcPoint(start, end, curve, i / 32);
    len += distance(prev, p);
    prev = p;
  }
  return len;
}

/**
 * Seat centres for a row. The number of seats is derived from the arc length,
 * and the end point is adjusted so seats land exactly `spacing` apart along the
 * original direction when the row is straight.
 */
export function layoutRow({ start, end, spacing, curve = 0 }: RowLayout): Point[] {
  const length = rowLength(start, end, curve);
  const count = seatCountFor(length, spacing);
  if (count === 1) return [{ x: round(start.x), y: round(start.y) }];
  return layoutSeats(start, end, count, curve);
}

/** Exactly `count` seat centres spread evenly between `start` and `end`. */
export function layoutSeats(start: Point, end: Point, count: number, curve = 0): Point[] {
  if (count <= 1) return [{ x: round(start.x), y: round(start.y) }];
  const points: Point[] = [];
  for (let i = 0; i < count; i++) {
    const p = arcPoint(start, end, curve, i / (count - 1));
    points.push({ x: round(p.x), y: round(p.y) });
  }
  return points;
}

/**
 * Recover the bow of an existing row from its seats: the signed distance from
 * the chord (first → last seat) to the middle seat.
 */
export function measureCurve(points: readonly Point[]): number {
  if (points.length < 3) return 0;
  const a = points[0]!;
  const b = points[points.length - 1]!;
  const chord = distance(a, b);
  if (chord < 1e-6) return 0;
  const m = points[Math.floor(points.length / 2)]!;
  let nx = -(b.y - a.y) / chord;
  let ny = (b.x - a.x) / chord;
  if (ny < 0 || (ny === 0 && nx < 0)) {
    nx = -nx;
    ny = -ny;
  }
  const mid = points.length % 2 === 1 ? m : midpoint(points[points.length / 2 - 1]!, m);
  return round((mid.x - (a.x + b.x) / 2) * nx + (mid.y - (a.y + b.y) / 2) * ny);
}

const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function rectFromPoints(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
  };
}

export const pointInRect = (p: Point, r: Rect) =>
  p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;

export function boundsOf(points: readonly Point[]): Rect | null {
  if (points.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
