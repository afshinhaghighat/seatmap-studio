import { useMemo, type ReactNode } from 'react';
import { describeSeat, formatPrice, indexVenue, summarizeSelection, type VenueIndex } from './selection';
import type { AvailabilityBySeatId, Venue } from './types';

export interface SelectionSummaryProps {
  venue: Venue;
  availabilityBySeatId: AvailabilityBySeatId;
  selectedSeatIds: readonly string[];
  /** Called when the user removes one seat. */
  onRemove: (seatId: string) => void;
  /** Called when the user clears the whole selection. Hides the button when omitted. */
  onClear?: () => void;
  maxSelection?: number;
  index?: VenueIndex;
  locale?: string;
  className?: string;
  /** Rendered under the total, e.g. your own "Continue" button. */
  children?: ReactNode;
}

/** Count, total and remove controls for the current selection. */
export function SelectionSummary({
  venue,
  availabilityBySeatId,
  selectedSeatIds,
  onRemove,
  onClear,
  maxSelection,
  index: indexProp,
  locale,
  className,
  children,
}: SelectionSummaryProps) {
  const index = useMemo(() => indexProp ?? indexVenue(venue), [indexProp, venue]);
  const summary = useMemo(
    () => summarizeSelection(index, selectedSeatIds, availabilityBySeatId),
    [index, selectedSeatIds, availabilityBySeatId],
  );
  const countText =
    maxSelection !== undefined && Number.isFinite(maxSelection)
      ? `${summary.count} of ${maxSelection} seats selected`
      : `${summary.count} ${summary.count === 1 ? 'seat' : 'seats'} selected`;

  return (
    <section className={['rsk-summary', className].filter(Boolean).join(' ')} data-rsk="summary" aria-label="Your seats">
      <header className="rsk-summary__header">
        <h3 className="rsk-summary__title">Your seats</h3>
        <span className="rsk-summary__count" data-testid="rsk-summary-count">
          {countText}
        </span>
      </header>
      {summary.items.length === 0 ? (
        <p className="rsk-summary__empty">No seats selected yet. Choose seats on the map or in the list.</p>
      ) : (
        <ul className="rsk-summary__items">
          {summary.items.map((item) => (
            <li key={item.seat.id} className="rsk-summary__item" data-seat-id={item.seat.id} data-status={item.status}>
              <span className="rsk-summary__seat">
                <span className="rsk-summary__name">{describeSeat(item)}</span>
                <span className="rsk-summary__meta">
                  {item.priceTier?.name}
                  {item.status === 'invalid' && <strong className="rsk-summary__warning"> · No longer available</strong>}
                </span>
              </span>
              <span className="rsk-summary__price">
                {item.status === 'invalid' ? <s>{formatPrice(item.priceMinor, summary.currency, locale)}</s> : formatPrice(item.priceMinor, summary.currency, locale)}
              </span>
              <button
                type="button"
                className="rsk-btn rsk-btn--ghost"
                onClick={() => onRemove(item.seat.id)}
                aria-label={`Remove ${describeSeat(item)}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <footer className="rsk-summary__footer">
        <span className="rsk-summary__total">
          Total <strong data-testid="rsk-summary-total">{formatPrice(summary.totalMinor, summary.currency, locale)}</strong>
        </span>
        {onClear && summary.count > 0 && (
          <button type="button" className="rsk-btn rsk-btn--ghost" onClick={onClear}>
            Clear all
          </button>
        )}
      </footer>
      {children}
    </section>
  );
}
