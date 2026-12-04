import type {
  AvailabilityBySeatId,
  PriceTier,
  RejectionReason,
  SeatRef,
  SeatStatus,
  Venue,
} from './types';

/**
 * Pure selection rules shared by the map, the list and the summary.
 * Nothing in this file depends on React or the DOM, so it can run on a
 * server, in a worker or in tests.
 */

export interface VenueIndex {
  venue: Venue;
  /** Seat ID → seat with its row, section and tier. */
  byId: Map<string, SeatRef>;
  /** All seats in document order (section → row → seat). */
  ordered: SeatRef[];
  tiersById: Map<string, PriceTier>;
}

/** Build lookup tables for a venue. Memoise the result per venue object. */
export function indexVenue(venue: Venue): VenueIndex {
  const tiersById = new Map(venue.priceTiers.map((t) => [t.id, t]));
  const byId = new Map<string, SeatRef>();
  const ordered: SeatRef[] = [];
  for (const section of venue.sections) {
    for (const row of section.rows) {
      for (const seat of row.seats) {
        const ref: SeatRef = { seat, row, section, priceTier: tiersById.get(seat.priceTierId) };
        byId.set(seat.id, ref);
        ordered.push(ref);
      }
    }
  }
  return { venue, byId, ordered, tiersById };
}

export const isAvailable = (availability: AvailabilityBySeatId, seatId: string): boolean =>
  availability[seatId] === 'available';

/** Status of one seat given availability and the current selection. */
export function getSeatStatus(
  seatId: string,
  availability: AvailabilityBySeatId,
  selected: ReadonlySet<string> | readonly string[],
): SeatStatus {
  const isSelected = Array.isArray(selected)
    ? selected.includes(seatId)
    : (selected as ReadonlySet<string>).has(seatId);
  const available = isAvailable(availability, seatId);
  if (isSelected) return available ? 'selected' : 'invalid';
  return available ? 'available' : 'unavailable';
}

/**
 * Selected seat IDs that are no longer available (or no longer exist in the
 * venue). The picker never removes these by itself — the parent owns the
 * selection and decides how to reconcile.
 */
export function getInvalidSeatIds(
  selectedSeatIds: readonly string[],
  availability: AvailabilityBySeatId,
  index?: VenueIndex,
): string[] {
  return selectedSeatIds.filter(
    (id) => !isAvailable(availability, id) || (index !== undefined && !index.byId.has(id)),
  );
}

export type ToggleResult =
  | { ok: true; nextIds: string[]; action: 'select' | 'deselect' }
  | { ok: false; nextIds: readonly string[]; reason: RejectionReason };

export interface ToggleOptions {
  availability: AvailabilityBySeatId;
  maxSelection?: number;
  index?: VenueIndex;
}

/**
 * Toggle a seat in a selection, enforcing the rules every view shares:
 *
 * - deselecting is always allowed (including invalid seats, so users can fix them)
 * - selecting requires the seat to exist and be available
 * - selecting is refused once `maxSelection` seats are selected; the current
 *   selection is returned untouched
 *
 * The returned `nextIds` preserves the original order and appends new seats.
 */
export function toggleSeat(selected: readonly string[], seatId: string, opts: ToggleOptions): ToggleResult {
  if (selected.includes(seatId)) {
    return { ok: true, nextIds: selected.filter((id) => id !== seatId), action: 'deselect' };
  }
  if (opts.index && !opts.index.byId.has(seatId)) {
    return { ok: false, nextIds: selected, reason: 'unknown-seat' };
  }
  if (!isAvailable(opts.availability, seatId)) {
    return { ok: false, nextIds: selected, reason: 'unavailable' };
  }
  const max = opts.maxSelection ?? Infinity;
  if (selected.length >= max) {
    return { ok: false, nextIds: selected, reason: 'max-selection' };
  }
  return { ok: true, nextIds: [...selected, seatId], action: 'select' };
}

/** Format integer minor units as a localised currency string. */
export function formatPrice(minor: number, currency: string, locale?: string): string {
  // Ask Intl how many fraction digits this currency uses (JPY → 0, GBP → 2, KWD → 3).
  const formatter = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  return formatter.format(minor / 10 ** digits);
}

export interface SelectionSummaryData {
  count: number;
  /** Sum of valid (still available) seats, in minor units. */
  totalMinor: number;
  currency: string;
  items: Array<SeatRef & { status: SeatStatus; priceMinor: number }>;
  invalidSeatIds: string[];
  /** True when there is at least one seat and none are invalid. */
  canContinue: boolean;
}

/** Everything a checkout summary needs, derived from the same rules as the views. */
export function summarizeSelection(
  index: VenueIndex,
  selectedSeatIds: readonly string[],
  availability: AvailabilityBySeatId,
): SelectionSummaryData {
  const items: SelectionSummaryData['items'] = [];
  const invalidSeatIds: string[] = [];
  let totalMinor = 0;
  for (const id of selectedSeatIds) {
    const ref = index.byId.get(id);
    if (!ref) {
      invalidSeatIds.push(id);
      continue;
    }
    const status = getSeatStatus(id, availability, selectedSeatIds);
    const priceMinor = ref.priceTier?.priceMinor ?? 0;
    if (status === 'invalid') invalidSeatIds.push(id);
    else totalMinor += priceMinor;
    items.push({ ...ref, status, priceMinor });
  }
  return {
    count: selectedSeatIds.length,
    totalMinor,
    currency: index.venue.currency,
    items,
    invalidSeatIds,
    canContinue: selectedSeatIds.length > 0 && invalidSeatIds.length === 0,
  };
}

const FEATURE_TEXT: Record<string, string> = {
  wheelchair: 'wheelchair space',
  companion: 'companion seat',
  'step-free': 'step-free access',
  'restricted-view': 'restricted view',
  aisle: 'aisle seat',
};

const STATUS_TEXT: Record<SeatStatus, string> = {
  available: 'available',
  selected: 'selected',
  unavailable: 'unavailable',
  invalid: 'selected, no longer available',
};

/** Short ticket-style name, e.g. "Stalls, Row F, Seat 12". */
export function describeSeat(ref: SeatRef): string {
  return `${ref.section.name}, Row ${ref.row.label}, Seat ${ref.seat.label}`;
}

/**
 * Full accessible label, e.g.
 * "Stalls, Row F, Seat 12, Premium £45.00, aisle seat, available".
 */
export function seatAccessibleLabel(ref: SeatRef, status: SeatStatus, currency: string, locale?: string): string {
  const parts = [describeSeat(ref)];
  if (ref.priceTier) parts.push(`${ref.priceTier.name} ${formatPrice(ref.priceTier.priceMinor, currency, locale)}`);
  for (const f of ref.seat.features ?? []) parts.push(FEATURE_TEXT[f] ?? f);
  parts.push(STATUS_TEXT[status]);
  return parts.join(', ');
}

export function rejectionMessage(reason: RejectionReason, ref: SeatRef | undefined, maxSelection?: number): string {
  const name = ref ? describeSeat(ref) : 'That seat';
  switch (reason) {
    case 'max-selection':
      return `You can select up to ${maxSelection} ${maxSelection === 1 ? 'seat' : 'seats'}. Remove a seat to choose ${name}.`;
    case 'unavailable':
      return `${name} is not available.`;
    case 'unknown-seat':
      return `${name} does not exist in this venue.`;
  }
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Bounding box of a set of seats (padded by the seat radius). */
export function seatBounds(refs: Iterable<SeatRef>, radius: number): Bounds | undefined {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const { seat } of refs) {
    minX = Math.min(minX, seat.x - radius);
    minY = Math.min(minY, seat.y - radius);
    maxX = Math.max(maxX, seat.x + radius);
    maxY = Math.max(maxY, seat.y + radius);
  }
  if (!Number.isFinite(minX)) return undefined;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/**
 * Keyboard navigation on the map: find the seat to move focus to from
 * `fromId` in a direction. Left/right stay within the row; up/down move to
 * the nearest seat (by x) in the neighbouring row of the same section list.
 */
export function neighbourSeat(
  refs: readonly SeatRef[],
  fromId: string,
  direction: 'left' | 'right' | 'up' | 'down',
): string | undefined {
  const from = refs.find((r) => r.seat.id === fromId);
  if (!from) return undefined;
  if (direction === 'left' || direction === 'right') {
    const rowSeats = refs.filter((r) => r.row.id === from.row.id).sort((a, b) => a.seat.x - b.seat.x);
    const i = rowSeats.findIndex((r) => r.seat.id === fromId);
    return rowSeats[i + (direction === 'right' ? 1 : -1)]?.seat.id;
  }
  // Rows ordered top-to-bottom by their average y.
  const rows = new Map<string, SeatRef[]>();
  for (const r of refs) rows.set(r.row.id, [...(rows.get(r.row.id) ?? []), r]);
  const avgY = (list: SeatRef[]) => list.reduce((s, r) => s + r.seat.y, 0) / list.length;
  const ordered = [...rows.values()].sort((a, b) => avgY(a) - avgY(b));
  const ri = ordered.findIndex((list) => list[0]!.row.id === from.row.id);
  const target = ordered[ri + (direction === 'down' ? 1 : -1)];
  if (!target) return undefined;
  let best: SeatRef | undefined;
  for (const r of target) {
    if (!best || Math.abs(r.seat.x - from.seat.x) < Math.abs(best.seat.x - from.seat.x)) best = r;
  }
  return best?.seat.id;
}
