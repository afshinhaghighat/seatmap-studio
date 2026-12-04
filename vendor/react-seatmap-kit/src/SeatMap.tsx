import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { SeatGlyph } from './SeatGlyph';
import { getSeatStatus, indexVenue, seatAccessibleLabel, seatBounds, type VenueIndex } from './selection';
import { useRovingFocus } from './useRovingFocus';
import { useViewportZoom } from './useViewportZoom';
import type { AvailabilityBySeatId, SeatRef, Venue } from './types';

export interface SeatMapProps {
  venue: Venue;
  availabilityBySeatId: AvailabilityBySeatId;
  selectedSeatIds: readonly string[];
  /** Called when the user taps, clicks or presses Enter/Space on a seat. */
  onSeatActivate: (seatId: string) => void;
  /** Highlight one section and fit it; `null`/`undefined` shows the whole venue. */
  activeSectionId?: string | null;
  /** Pre-built index (pass it when you already have one to avoid recomputing). */
  index?: VenueIndex;
  /** Allow a plain mouse wheel to zoom. Default false: Ctrl/⌘ + wheel zooms, wheel scrolls the page. */
  wheelZoomWithoutModifier?: boolean;
  /** Scale at which seat numbers appear on available seats. Default 1.75. */
  labelScaleThreshold?: number;
  locale?: string;
  className?: string;
}

const WHEELCHAIR = 'wheelchair';

/**
 * The SVG seat map. React renders every seat; `d3-zoom` handles pan, pinch
 * and wheel gestures on the viewport group. Fully controlled: it never stores
 * the selection itself.
 */
export function SeatMap({
  venue,
  availabilityBySeatId,
  selectedSeatIds,
  onSeatActivate,
  activeSectionId,
  index: indexProp,
  wheelZoomWithoutModifier = false,
  labelScaleThreshold = 1.75,
  locale,
  className,
}: SeatMapProps) {
  const index = useMemo(() => indexProp ?? indexVenue(venue), [indexProp, venue]);
  const svgRef = useRef<SVGSVGElement>(null);
  const viewportRef = useRef<SVGGElement>(null);
  const [wheelHint, setWheelHint] = useState(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const r = venue.seatRadius ?? 10;
  const { width, height } = venue.viewBox;

  const { zoomIn, zoomOut, fit, transform } = useViewportZoom(svgRef, viewportRef, {
    width,
    height,
    wheelZoomWithoutModifier,
    onIgnoredWheel: () => {
      setWheelHint(true);
      clearTimeout(hintTimer.current);
      hintTimer.current = setTimeout(() => setWheelHint(false), 1500);
    },
  });
  useEffect(() => () => clearTimeout(hintTimer.current), []);

  const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);
  const visibleRefs = useMemo(
    () => (activeSectionId ? index.ordered.filter((ref) => ref.section.id === activeSectionId) : index.ordered),
    [index, activeSectionId],
  );
  const activeBounds = useMemo(
    () => (activeSectionId ? seatBounds(visibleRefs, r * 2) : undefined),
    [activeSectionId, visibleRefs, r],
  );

  // Fit the active section whenever it changes.
  useEffect(() => {
    fit(activeBounds);
  }, [fit, activeBounds]);

  const preferredFocus =
    visibleRefs.find((ref) => selectedSet.has(ref.seat.id))?.seat.id ??
    visibleRefs.find((ref) => availabilityBySeatId[ref.seat.id] === 'available')?.seat.id;
  const roving = useRovingFocus<SVGGElement>(visibleRefs, preferredFocus, onSeatActivate);

  // Tap vs. drag: remember where the pointer went down and ignore the click if it moved.
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const onPointerDownCapture = (e: ReactPointerEvent) => {
    downAt.current = { x: e.clientX, y: e.clientY };
  };
  const movedTooFar = (e: { clientX: number; clientY: number }) => {
    const d = downAt.current;
    return d !== null && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8;
  };

  const sectionLabels = useMemo(
    () =>
      venue.sections.map((section) => {
        const refs = index.ordered.filter((ref) => ref.section.id === section.id);
        const bounds = seatBounds(refs, r);
        // Put the label in front of the section's first row, centred on the section.
        const firstRow = refs.filter((ref) => ref.row.id === section.rows[0]?.id);
        const cx = bounds ? bounds.x + bounds.width / 2 : 0;
        const front = firstRow.reduce<SeatRef | undefined>(
          (best, ref) => (!best || Math.abs(ref.seat.x - cx) < Math.abs(best.seat.x - cx) ? ref : best),
          undefined,
        );
        const label = bounds && front ? { x: cx, y: front.seat.y - r * 2.2 } : undefined;
        return { section, label, refs };
      }),
    [venue, index, r],
  );

  const showNumbers = transform.k >= labelScaleThreshold;

  return (
    <div className={['rsk-map', className].filter(Boolean).join(' ')} data-rsk="map">
      <div className="rsk-map__controls" role="group" aria-label="Map zoom">
        <button type="button" className="rsk-btn rsk-btn--icon" onClick={zoomIn} aria-label="Zoom in" title="Zoom in">
          +
        </button>
        <button type="button" className="rsk-btn rsk-btn--icon" onClick={zoomOut} aria-label="Zoom out" title="Zoom out">
          −
        </button>
        <button type="button" className="rsk-btn" onClick={() => fit(activeBounds)} title="Fit to view">
          Fit
        </button>
      </div>
      <svg
        ref={svgRef}
        className="rsk-map__svg"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        role="group"
        aria-label={`Seat map, ${venue.name}. Use arrow keys to move between seats and Enter to select.`}
        data-zoom={transform.k.toFixed(2)}
        style={{ '--rsk-map-aspect': `${width} / ${height}` } as CSSProperties}
        onPointerDownCapture={onPointerDownCapture}
      >
        <g ref={viewportRef} className="rsk-map__viewport">
          {venue.stage && (
            <g className="rsk-stage" aria-hidden="true">
              <rect x={venue.stage.x} y={venue.stage.y} width={venue.stage.width} height={venue.stage.height} rx={8} />
              <text x={venue.stage.x + venue.stage.width / 2} y={venue.stage.y + venue.stage.height / 2} dominantBaseline="central" textAnchor="middle">
                {venue.stage.label ?? 'Stage'}
              </text>
            </g>
          )}
          {sectionLabels.map(({ section, label, refs }) => {
            const dimmed = !!activeSectionId && activeSectionId !== section.id;
            return (
              <g key={section.id} className="rsk-section" data-section-id={section.id} data-dimmed={dimmed || undefined}>
                {label && (
                  <text className="rsk-section__label" x={label.x} y={label.y} textAnchor="middle" aria-hidden="true">
                    {section.name}
                  </text>
                )}
                <RowLabels refs={refs} r={r} />
                {refs.map((ref) => {
                  const id = ref.seat.id;
                  const status = getSeatStatus(id, availabilityBySeatId, selectedSet);
                  const wheelchair = ref.seat.features?.includes(WHEELCHAIR) ?? false;
                  const focusable = !dimmed;
                  return (
                    <g
                      key={id}
                      ref={roving.register(id)}
                      className="rsk-seat"
                      data-seat-id={id}
                      data-status={status}
                      data-tier={ref.seat.priceTierId}
                      data-wheelchair={wheelchair || undefined}
                      transform={`translate(${ref.seat.x} ${ref.seat.y})`}
                      role="button"
                      tabIndex={focusable ? (roving.tabStopId === id ? 0 : -1) : undefined}
                      aria-pressed={status === 'selected' || status === 'invalid'}
                      aria-disabled={status === 'unavailable' || undefined}
                      aria-hidden={dimmed || undefined}
                      aria-label={seatAccessibleLabel(ref, status, venue.currency, locale)}
                      style={ref.priceTier?.color ? ({ '--rsk-tier-color': ref.priceTier.color } as CSSProperties) : undefined}
                      onClick={(e) => {
                        if (movedTooFar(e)) return;
                        onSeatActivate(id);
                      }}
                      onKeyDown={focusable ? roving.onKeyDown(id) : undefined}
                      onFocus={roving.onFocus(id)}
                    >
                      <title>{seatAccessibleLabel(ref, status, venue.currency, locale)}</title>
                      {/* Larger invisible hit area for touch. */}
                      <circle className="rsk-seat__hit" r={r * 1.3} />
                      <circle className="rsk-seat__ring" r={r + 3.5} />
                      {wheelchair ? (
                        <rect className="rsk-seat__shape" x={-r} y={-r} width={r * 2} height={r * 2} rx={r * 0.3} />
                      ) : (
                        <circle className="rsk-seat__shape" r={r} />
                      )}
                      <SeatGlyph status={status} r={r} />
                      {showNumbers && status === 'available' && (
                        <text className="rsk-seat__label" dominantBaseline="central" textAnchor="middle" aria-hidden="true">
                          {ref.seat.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </g>
      </svg>
      <div className="rsk-map__hint" data-visible={wheelHint || undefined} aria-hidden="true">
        Hold Ctrl (⌘ on Mac) and scroll to zoom
      </div>
    </div>
  );
}

function RowLabels({ refs, r }: { refs: SeatRef[]; r: number }) {
  const rows = useMemo(() => {
    const byRow = new Map<string, SeatRef[]>();
    for (const ref of refs) byRow.set(ref.row.id, [...(byRow.get(ref.row.id) ?? []), ref]);
    return [...byRow.values()].map((list) => {
      const first = list.reduce((a, b) => (b.seat.x < a.seat.x ? b : a));
      return { id: list[0]!.row.id, label: list[0]!.row.label, x: first.seat.x - r * 2.2, y: first.seat.y };
    });
  }, [refs, r]);
  return (
    <g className="rsk-row-labels" aria-hidden="true">
      {rows.map((row) => (
        <text key={row.id} x={row.x} y={row.y} dominantBaseline="central" textAnchor="middle">
          {row.label}
        </text>
      ))}
    </g>
  );
}
