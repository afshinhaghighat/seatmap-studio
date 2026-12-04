/**
 * Framework-free entry point: `import { toggleSeat } from 'react-seatmap-kit/core'`.
 * Safe to use on a server or in a worker — no React, no DOM, no D3.
 */
export { validateVenue, assertValidVenue } from './schema';
export type { ValidationIssue, ValidationResult } from './schema';
export {
  indexVenue,
  isAvailable,
  getSeatStatus,
  getInvalidSeatIds,
  toggleSeat,
  formatPrice,
  summarizeSelection,
  describeSeat,
  seatAccessibleLabel,
  rejectionMessage,
  seatBounds,
  neighbourSeat,
} from './selection';
export type { VenueIndex, ToggleResult, ToggleOptions, SelectionSummaryData, Bounds } from './selection';
export type * from './types';
