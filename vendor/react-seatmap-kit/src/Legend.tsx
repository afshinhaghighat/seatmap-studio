import { StatusIcon } from './SeatGlyph';
import { formatPrice } from './selection';
import type { SeatStatus, Venue } from './types';

const STATUSES: Array<{ status: SeatStatus; label: string }> = [
  { status: 'available', label: 'Available' },
  { status: 'selected', label: 'Selected' },
  { status: 'unavailable', label: 'Unavailable' },
  { status: 'invalid', label: 'No longer available' },
];

export interface LegendProps {
  venue: Venue;
  locale?: string;
  className?: string;
}

/** Persistent legend: seat states (shape + glyph + colour) and price tiers. */
export function Legend({ venue, locale, className }: LegendProps) {
  const hasWheelchair = venue.sections.some((s) => s.rows.some((r) => r.seats.some((seat) => seat.features?.includes('wheelchair'))));
  return (
    <div className={['rsk-legend', className].filter(Boolean).join(' ')} data-rsk="legend">
      <ul className="rsk-legend__group" aria-label="Seat states">
        {STATUSES.map(({ status, label }) => (
          <li key={status} className="rsk-legend__item">
            <StatusIcon status={status} />
            <span>{label}</span>
          </li>
        ))}
        {hasWheelchair && (
          <li className="rsk-legend__item">
            <StatusIcon status="available" wheelchair />
            <span>Wheelchair space</span>
          </li>
        )}
      </ul>
      <ul className="rsk-legend__group" aria-label="Price tiers">
        {venue.priceTiers.map((tier) => (
          <li key={tier.id} className="rsk-legend__item">
            <span className="rsk-legend__swatch" style={tier.color ? { background: tier.color } : undefined} aria-hidden="true" />
            <span>
              {tier.name} <strong>{formatPrice(tier.priceMinor, venue.currency, locale)}</strong>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
