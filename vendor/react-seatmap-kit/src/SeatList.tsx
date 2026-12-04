import { useMemo } from 'react';
import { StatusIcon } from './SeatGlyph';
import { formatPrice, getSeatStatus, indexVenue, seatAccessibleLabel, type VenueIndex } from './selection';
import { useRovingFocus } from './useRovingFocus';
import type { AvailabilityBySeatId, Row, SeatRef, Section, Venue } from './types';

export interface SeatListProps {
  venue: Venue;
  availabilityBySeatId: AvailabilityBySeatId;
  selectedSeatIds: readonly string[];
  onSeatActivate: (seatId: string) => void;
  /** Only list this section; `null`/`undefined` lists every section. */
  activeSectionId?: string | null;
  index?: VenueIndex;
  locale?: string;
  className?: string;
}

/**
 * Accessible list view of the same seats as the map, built from native
 * `<button>` elements. It uses exactly the same selection rules, so either
 * view can be used on its own.
 */
export function SeatList({
  venue,
  availabilityBySeatId,
  selectedSeatIds,
  onSeatActivate,
  activeSectionId,
  index: indexProp,
  locale,
  className,
}: SeatListProps) {
  const index = useMemo(() => indexProp ?? indexVenue(venue), [indexProp, venue]);
  const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);
  const refs = useMemo(
    () => (activeSectionId ? index.ordered.filter((ref) => ref.section.id === activeSectionId) : index.ordered),
    [index, activeSectionId],
  );

  const grouped = useMemo(() => {
    const sections = new Map<string, { section: Section; rows: Map<string, { row: Row; seats: SeatRef[] }> }>();
    for (const ref of refs) {
      let s = sections.get(ref.section.id);
      if (!s) sections.set(ref.section.id, (s = { section: ref.section, rows: new Map() }));
      let r = s.rows.get(ref.row.id);
      if (!r) s.rows.set(ref.row.id, (r = { row: ref.row, seats: [] }));
      r.seats.push(ref);
    }
    for (const s of sections.values()) for (const r of s.rows.values()) r.seats.sort((a, b) => a.seat.x - b.seat.x);
    return [...sections.values()];
  }, [refs]);

  const preferredFocus =
    refs.find((ref) => selectedSet.has(ref.seat.id))?.seat.id ??
    refs.find((ref) => availabilityBySeatId[ref.seat.id] === 'available')?.seat.id;
  const roving = useRovingFocus<HTMLButtonElement>(refs, preferredFocus, onSeatActivate);

  return (
    <div className={['rsk-list', className].filter(Boolean).join(' ')} data-rsk="list">
      {grouped.map(({ section, rows }) => (
        <section key={section.id} className="rsk-list__section" aria-labelledby={`rsk-list-${section.id}`}>
          <h3 id={`rsk-list-${section.id}`} className="rsk-list__heading">
            {section.name}
          </h3>
          {[...rows.values()].map(({ row, seats }) => (
            <div key={row.id} className="rsk-list__row" role="group" aria-label={`${section.name}, Row ${row.label}`}>
              <span className="rsk-list__row-label" aria-hidden="true">
                {row.label}
              </span>
              <div className="rsk-list__seats">
                {seats.map((ref) => {
                  const id = ref.seat.id;
                  const status = getSeatStatus(id, availabilityBySeatId, selectedSet);
                  const label = seatAccessibleLabel(ref, status, venue.currency, locale);
                  return (
                    <button
                      key={id}
                      ref={roving.register(id)}
                      type="button"
                      className="rsk-list__seat"
                      data-seat-id={id}
                      data-status={status}
                      aria-pressed={status === 'selected' || status === 'invalid'}
                      aria-disabled={status === 'unavailable' || undefined}
                      aria-label={label}
                      title={label}
                      tabIndex={roving.tabStopId === id ? 0 : -1}
                      onClick={() => onSeatActivate(id)}
                      onKeyDown={roving.onKeyDown(id)}
                      onFocus={roving.onFocus(id)}
                    >
                      <StatusIcon status={status} wheelchair={ref.seat.features?.includes('wheelchair')} />
                      <span className="rsk-list__seat-number">{ref.seat.label}</span>
                      {ref.priceTier && (
                        <span className="rsk-list__seat-price" aria-hidden="true">
                          {formatPrice(ref.priceTier.priceMinor, venue.currency, locale)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
