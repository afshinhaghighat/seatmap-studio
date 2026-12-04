import type { PriceTier, Row, Seat, Section, Stage, Venue } from 'react-seatmap-kit/core';
import { layoutRow, layoutSeats, measureCurve, type Point } from './geometry';
import { collectIds, nextRowLabel, slug, uniqueId } from './ids';

/**
 * Pure venue edits. Each takes a venue and returns a new one, sharing every
 * section, row and seat it didn't touch. The store records the before/after
 * venue of each command for undo, so these never need inverse functions, and
 * undo restores coordinates, labels and price tiers exactly.
 */

type SeatPatch = Partial<Pick<Seat, 'label' | 'x' | 'y' | 'priceTierId' | 'features'>>;

function mapSeats(venue: Venue, fn: (seat: Seat, row: Row, section: Section) => Seat): Venue {
  let changed = false;
  const sections = venue.sections.map((section) => {
    let sectionChanged = false;
    const rows = section.rows.map((row) => {
      let rowChanged = false;
      const seats = row.seats.map((seat) => {
        const next = fn(seat, row, section);
        if (next !== seat) rowChanged = true;
        return next;
      });
      if (!rowChanged) return row;
      sectionChanged = true;
      return { ...row, seats };
    });
    if (!sectionChanged) return section;
    changed = true;
    return { ...section, rows };
  });
  return changed ? { ...venue, sections } : venue;
}

function mapRow(venue: Venue, rowId: string, fn: (row: Row, section: Section) => Row): Venue {
  return {
    ...venue,
    sections: venue.sections.map((section) =>
      section.rows.some((r) => r.id === rowId)
        ? { ...section, rows: section.rows.map((r) => (r.id === rowId ? fn(r, section) : r)) }
        : section,
    ),
  };
}

export function findRow(venue: Venue, rowId: string): { row: Row; section: Section } | undefined {
  for (const section of venue.sections) {
    const row = section.rows.find((r) => r.id === rowId);
    if (row) return { row, section };
  }
  return undefined;
}

export function findSeat(venue: Venue, seatId: string): { seat: Seat; row: Row; section: Section } | undefined {
  for (const section of venue.sections) {
    for (const row of section.rows) {
      const seat = row.seats.find((s) => s.id === seatId);
      if (seat) return { seat, row, section };
    }
  }
  return undefined;
}

export function allSeats(venue: Venue): Seat[] {
  return venue.sections.flatMap((s) => s.rows.flatMap((r) => r.seats));
}

export function seatCount(venue: Venue): number {
  return venue.sections.reduce((n, s) => n + s.rows.reduce((m, r) => m + r.seats.length, 0), 0);
}

/** The row IDs whose every seat is in `seatIds`. */
export function fullySelectedRows(venue: Venue, seatIds: ReadonlySet<string>): string[] {
  const out: string[] = [];
  for (const section of venue.sections) {
    for (const row of section.rows) {
      if (row.seats.length > 0 && row.seats.every((s) => seatIds.has(s.id))) out.push(row.id);
    }
  }
  return out;
}

// ─── Rows ────────────────────────────────────────────────────────────────────

export interface AddRowInput {
  sectionId: string;
  start: Point;
  end: Point;
  spacing: number;
  curve?: number;
  priceTierId: string;
  label?: string;
  /** Number the seats right-to-left instead of left-to-right. */
  reverseNumbering?: boolean;
}

export function addRow(venue: Venue, input: AddRowInput): { venue: Venue; rowId: string; seatIds: string[] } {
  const section = venue.sections.find((s) => s.id === input.sectionId);
  if (!section) throw new Error(`Unknown section "${input.sectionId}".`);
  const label = input.label?.trim() || nextRowLabel(venue, section.id);
  const ids = collectIds(venue);
  const rowId = uniqueId(`${section.id}-${slug(label)}`, ids.rows);
  // Number seats from house left (smaller x) unless asked otherwise.
  const [a, b] = input.start.x <= input.end.x ? [input.start, input.end] : [input.end, input.start];
  const points = layoutRow({ start: a, end: b, spacing: input.spacing, curve: input.curve ?? 0 });
  const ordered = input.reverseNumbering ? [...points].reverse() : points;
  const seats: Seat[] = ordered.map((p, i) => ({
    id: uniqueId(`${rowId}-${i + 1}`, ids.seats),
    label: String(i + 1),
    x: p.x,
    y: p.y,
    priceTierId: input.priceTierId,
  }));
  const row: Row = { id: rowId, label, seats };
  const next = {
    ...venue,
    sections: venue.sections.map((s) => (s.id === section.id ? { ...s, rows: [...s.rows, row] } : s)),
  };
  return { venue: next, rowId, seatIds: seats.map((s) => s.id) };
}

export function relabelRow(venue: Venue, rowId: string, label: string): Venue {
  const clean = label.trim();
  if (!clean) return venue;
  return mapRow(venue, rowId, (row) => ({ ...row, label: clean }));
}

/** Renumber seat labels in their current order. IDs are untouched. */
export function renumberRow(
  venue: Venue,
  rowId: string,
  opts: { start?: number; step?: number; reverse?: boolean; prefix?: string } = {},
): Venue {
  const { start = 1, step = 1, reverse = false, prefix = '' } = opts;
  return mapRow(venue, rowId, (row) => {
    // Order seats by position along the row, house left first.
    const order = sortAlongRow(row.seats);
    if (reverse) order.reverse();
    const labels = new Map(order.map((s, i) => [s.id, `${prefix}${start + i * step}`]));
    return { ...row, seats: row.seats.map((s) => ({ ...s, label: labels.get(s.id) ?? s.label })) };
  });
}

function sortAlongRow(seats: readonly Seat[]): Seat[] {
  if (seats.length < 2) return [...seats];
  const xs = seats.map((s) => s.x);
  const ys = seats.map((s) => s.y);
  const spanX = Math.max(...xs) - Math.min(...xs);
  const spanY = Math.max(...ys) - Math.min(...ys);
  return [...seats].sort((a, b) => (spanX >= spanY ? a.x - b.x : a.y - b.y));
}

/** Endpoints of a row: its two seats furthest along the row's main axis. */
function rowEnds(row: Row): [Point, Point] | null {
  if (row.seats.length === 0) return null;
  const sorted = sortAlongRow(row.seats);
  return [sorted[0]!, sorted[sorted.length - 1]!];
}

/**
 * Re-lay a row with the same number of seats along a new arc. Keeps each seat's
 * ID, label and tier; only coordinates change.
 */
export function reshapeRow(venue: Venue, rowId: string, opts: { curve?: number; spacing?: number }): Venue {
  return mapRow(venue, rowId, (row) => {
    const ends = rowEnds(row);
    if (!ends || row.seats.length < 2) return row;
    const sorted = sortAlongRow(row.seats);
    let [a, b] = ends;
    const curve = opts.curve ?? measureCurve(sorted);
    if (opts.spacing !== undefined) {
      // Keep the row centred while changing the gap between seats.
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      // Arc length should be spacing × gaps; solve for the chord with a few fixed-point steps.
      const arc = opts.spacing * (row.seats.length - 1);
      let newLen = arc;
      for (let i = 0; i < 6; i++) newLen = arc * chordFactor(newLen, curve);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      a = { x: mx - (ux * newLen) / 2, y: my - (uy * newLen) / 2 };
      b = { x: mx + (ux * newLen) / 2, y: my + (uy * newLen) / 2 };
    }
    const points = layoutSeats(a, b, row.seats.length, curve);
    const byId = new Map(sorted.map((s, i) => [s.id, points[i]!]));
    return { ...row, seats: row.seats.map((s) => ({ ...s, ...byId.get(s.id)! })) };
  });
}

/** Ratio of chord to arc length for a bow, so spacing is measured along the arc. */
function chordFactor(chord: number, curve: number): number {
  if (Math.abs(curve) < 1e-6 || chord < 1e-6) return 1;
  const half = chord / 2;
  const r = (half * half + curve * curve) / (2 * Math.abs(curve));
  const theta = 2 * Math.asin(Math.min(1, half / r));
  const arc = r * theta;
  return chord / arc;
}

/** Measure the current spacing of a row along its arc (mean neighbour distance). */
export function measureSpacing(row: Row): number {
  const sorted = sortAlongRow(row.seats);
  if (sorted.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < sorted.length; i++) {
    total += Math.hypot(sorted[i]!.x - sorted[i - 1]!.x, sorted[i]!.y - sorted[i - 1]!.y);
  }
  return Math.round((total / (sorted.length - 1)) * 10) / 10;
}

export function measureRowCurve(row: Row): number {
  return measureCurve(sortAlongRow(row.seats));
}

/** Copy a row (new IDs, next free label) offset by `dx`, `dy`. */
export function duplicateRow(venue: Venue, rowId: string, dx: number, dy: number): { venue: Venue; rowId: string; seatIds: string[] } {
  const found = findRow(venue, rowId);
  if (!found) return { venue, rowId, seatIds: [] };
  const { row, section } = found;
  const ids = collectIds(venue);
  const label = nextRowLabel(venue, section.id);
  const newRowId = uniqueId(`${section.id}-${slug(label)}`, ids.rows);
  const seats = row.seats.map((s) => ({
    ...s,
    id: uniqueId(`${newRowId}-${s.label}`, ids.seats),
    x: round2(s.x + dx),
    y: round2(s.y + dy),
  }));
  const copy: Row = { id: newRowId, label, seats };
  const next = {
    ...venue,
    sections: venue.sections.map((s) => {
      if (s.id !== section.id) return s;
      const idx = s.rows.findIndex((r) => r.id === rowId);
      const rows = [...s.rows];
      rows.splice(idx + 1, 0, copy);
      return { ...s, rows };
    }),
  };
  return { venue: next, rowId: newRowId, seatIds: seats.map((s) => s.id) };
}

export function moveRowToSection(venue: Venue, rowId: string, sectionId: string): Venue {
  const found = findRow(venue, rowId);
  if (!found || found.section.id === sectionId) return venue;
  return {
    ...venue,
    sections: venue.sections.map((s) => {
      if (s.id === found.section.id) return { ...s, rows: s.rows.filter((r) => r.id !== rowId) };
      if (s.id === sectionId) return { ...s, rows: [...s.rows, found.row] };
      return s;
    }),
  };
}

// ─── Seats ───────────────────────────────────────────────────────────────────

const round2 = (n: number) => Math.round(n * 100) / 100 + 0;

export function moveSeats(venue: Venue, seatIds: Iterable<string>, dx: number, dy: number): Venue {
  const ids = new Set(seatIds);
  if (ids.size === 0 || (dx === 0 && dy === 0)) return venue;
  return mapSeats(venue, (seat) => (ids.has(seat.id) ? { ...seat, x: round2(seat.x + dx), y: round2(seat.y + dy) } : seat));
}

export function updateSeat(venue: Venue, seatId: string, patch: SeatPatch): Venue {
  return mapSeats(venue, (seat) => {
    if (seat.id !== seatId) return seat;
    const next: Seat = { ...seat, ...patch };
    if (next.features && next.features.length === 0) delete next.features;
    if (typeof patch.label === 'string' && !patch.label.trim()) next.label = seat.label;
    return next;
  });
}

export function setSeatTier(venue: Venue, seatIds: Iterable<string>, priceTierId: string): Venue {
  const ids = new Set(seatIds);
  return mapSeats(venue, (seat) => (ids.has(seat.id) && seat.priceTierId !== priceTierId ? { ...seat, priceTierId } : seat));
}

export function setSeatFeature(venue: Venue, seatIds: Iterable<string>, feature: string, on: boolean): Venue {
  const ids = new Set(seatIds);
  return mapSeats(venue, (seat) => {
    if (!ids.has(seat.id)) return seat;
    const has = seat.features?.includes(feature) ?? false;
    if (has === on) return seat;
    const features = on ? [...(seat.features ?? []), feature] : (seat.features ?? []).filter((f) => f !== feature);
    const next: Seat = { ...seat, features };
    if (features.length === 0) delete next.features;
    return next;
  });
}

/** Remove seats. Rows left empty are removed too. */
export function deleteSeats(venue: Venue, seatIds: Iterable<string>): Venue {
  const ids = new Set(seatIds);
  if (ids.size === 0) return venue;
  return {
    ...venue,
    sections: venue.sections.map((section) => ({
      ...section,
      rows: section.rows
        .map((row) => (row.seats.some((s) => ids.has(s.id)) ? { ...row, seats: row.seats.filter((s) => !ids.has(s.id)) } : row))
        .filter((row) => row.seats.length > 0),
    })),
  };
}

// ─── Sections ────────────────────────────────────────────────────────────────

export function addSection(venue: Venue, name: string): { venue: Venue; sectionId: string } {
  const ids = collectIds(venue);
  const sectionId = uniqueId(slug(name), ids.sections);
  return { venue: { ...venue, sections: [...venue.sections, { id: sectionId, name: name.trim() || 'Section', rows: [] }] }, sectionId };
}

export function renameSection(venue: Venue, sectionId: string, name: string): Venue {
  const clean = name.trim();
  if (!clean) return venue;
  return { ...venue, sections: venue.sections.map((s) => (s.id === sectionId ? { ...s, name: clean } : s)) };
}

/** Delete a section and its rows. The last section can't be deleted. */
export function deleteSection(venue: Venue, sectionId: string): Venue {
  if (venue.sections.length <= 1) return venue;
  return { ...venue, sections: venue.sections.filter((s) => s.id !== sectionId) };
}

// ─── Price tiers ─────────────────────────────────────────────────────────────

export function addTier(venue: Venue, tier: Omit<PriceTier, 'id'> & { id?: string }): { venue: Venue; tierId: string } {
  const ids = collectIds(venue);
  const tierId = uniqueId(tier.id ?? slug(tier.name), ids.tiers);
  return { venue: { ...venue, priceTiers: [...venue.priceTiers, { ...tier, id: tierId }] }, tierId };
}

export function updateTier(venue: Venue, tierId: string, patch: Partial<Omit<PriceTier, 'id'>>): Venue {
  return {
    ...venue,
    priceTiers: venue.priceTiers.map((t) => {
      if (t.id !== tierId) return t;
      const next = { ...t, ...patch };
      if (typeof patch.name === 'string' && !patch.name.trim()) next.name = t.name;
      if (patch.priceMinor !== undefined) next.priceMinor = Math.max(0, Math.round(patch.priceMinor));
      return next;
    }),
  };
}

/** Delete a tier, moving its seats to `fallbackTierId`. The last tier can't be deleted. */
export function deleteTier(venue: Venue, tierId: string, fallbackTierId: string): Venue {
  if (venue.priceTiers.length <= 1 || tierId === fallbackTierId) return venue;
  if (!venue.priceTiers.some((t) => t.id === fallbackTierId)) return venue;
  const moved = mapSeats(venue, (seat) => (seat.priceTierId === tierId ? { ...seat, priceTierId: fallbackTierId } : seat));
  return { ...moved, priceTiers: moved.priceTiers.filter((t) => t.id !== tierId) };
}

// ─── Venue ───────────────────────────────────────────────────────────────────

export interface VenuePatch {
  name?: string;
  currency?: string;
  viewBox?: { width: number; height: number };
  seatRadius?: number;
  stage?: Stage | undefined;
}

export function updateVenue(venue: Venue, patch: VenuePatch): Venue {
  const next: Venue = { ...venue };
  if (patch.name !== undefined && patch.name.trim()) next.name = patch.name.trim();
  if (patch.currency !== undefined && /^[A-Z]{3}$/.test(patch.currency)) next.currency = patch.currency;
  if (patch.viewBox && patch.viewBox.width > 0 && patch.viewBox.height > 0) next.viewBox = patch.viewBox;
  if (patch.seatRadius !== undefined && patch.seatRadius > 0) next.seatRadius = patch.seatRadius;
  if ('stage' in patch) {
    if (patch.stage) next.stage = patch.stage;
    else delete next.stage;
  }
  return next;
}

export function createBlankVenue(name = 'Untitled venue'): Venue {
  return {
    schemaVersion: 1,
    id: slug(name),
    name,
    currency: 'GBP',
    viewBox: { width: 1000, height: 700 },
    seatRadius: 11,
    stage: { x: 300, y: 40, width: 400, height: 70, label: 'Stage' },
    priceTiers: [{ id: 'standard', name: 'Standard', priceMinor: 3500, color: '#2f7d6d' }],
    sections: [{ id: 'stalls', name: 'Stalls', rows: [] }],
  };
}
