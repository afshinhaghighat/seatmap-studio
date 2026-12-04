/**
 * Venue data model.
 *
 * The venue describes *geometry and identity only*: sections, rows, seats,
 * coordinates, labels, accessibility metadata and price tiers. It is expected
 * to be stable for the lifetime of a page. Live availability is supplied
 * separately (see {@link AvailabilityBySeatId}) so the venue can be cached.
 */

/** Accessibility metadata a seat may carry. Unknown strings are allowed. */
export type SeatFeature =
  | 'wheelchair'
  | 'companion'
  | 'step-free'
  | 'restricted-view'
  | 'aisle'
  | (string & {});

export interface Seat {
  /** Globally unique, stable identifier. Never reuse an ID for a different seat. */
  id: string;
  /** Seat number as printed on the ticket, e.g. "12". */
  label: string;
  /** Centre of the seat in venue coordinates (same space as `venue.viewBox`). */
  x: number;
  y: number;
  /** Price tier ID. Must match an entry in `venue.priceTiers`. */
  priceTierId: string;
  /** Optional accessibility or comfort metadata. */
  features?: SeatFeature[];
}

export interface Row {
  /** Unique within the venue. */
  id: string;
  /** Row label as printed on the ticket, e.g. "F". */
  label: string;
  seats: Seat[];
}

export interface Section {
  /** Unique within the venue. */
  id: string;
  /** Human-readable name, e.g. "Stalls". */
  name: string;
  rows: Row[];
}

export interface PriceTier {
  id: string;
  /** Human-readable tier name, e.g. "Premium". */
  name: string;
  /** Price in integer minor units of `venue.currency` (pence, cents, ...). */
  priceMinor: number;
  /** Optional accent colour for this tier. Any CSS colour. */
  color?: string;
}

export interface Stage {
  x: number;
  y: number;
  width: number;
  height: number;
  label?: string;
}

export interface Venue {
  /** Schema version. Currently `1`. */
  schemaVersion: 1;
  id: string;
  name: string;
  /** ISO 4217 currency code used for every price tier, e.g. "GBP". */
  currency: string;
  /** The coordinate space seats are positioned in. */
  viewBox: { width: number; height: number };
  /** Seat radius in venue units. Defaults to 10. */
  seatRadius?: number;
  stage?: Stage;
  priceTiers: PriceTier[];
  sections: Section[];
}

/** Availability as supplied by the host application. */
export type Availability = 'available' | 'unavailable';

/**
 * Map of seat ID → availability. Seats missing from the map are treated as
 * `unavailable` so a partial feed can never oversell.
 */
export type AvailabilityBySeatId = Readonly<Record<string, Availability | undefined>>;

/**
 * The visual / semantic status of a seat. Every status is distinguishable
 * by shape and glyph, not just colour.
 *
 * - `available`   — can be selected
 * - `selected`    — selected and still available
 * - `unavailable` — cannot be selected
 * - `invalid`     — selected by the user but no longer available; the host must reconcile it
 */
export type SeatStatus = 'available' | 'selected' | 'unavailable' | 'invalid';

/** A seat together with the context needed to describe it. */
export interface SeatRef {
  seat: Seat;
  row: Row;
  section: Section;
  priceTier: PriceTier | undefined;
}

/** Why a selection attempt was refused. */
export type RejectionReason = 'max-selection' | 'unavailable' | 'unknown-seat';

export interface SelectionRejection {
  seatId: string;
  reason: RejectionReason;
  /** Human-readable explanation, already shown to the user by the picker. */
  message: string;
}

/** Second argument of `onSelectionChange`. */
export interface SelectionChangeMeta {
  /** What triggered the change. */
  action: 'select' | 'deselect' | 'clear';
  /** The seat that was toggled, if any. */
  seatId?: string;
  /** Which view the change came from. */
  source: 'map' | 'list' | 'summary' | 'api';
}
