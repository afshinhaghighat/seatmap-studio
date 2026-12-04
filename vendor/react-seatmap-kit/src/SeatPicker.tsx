import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Legend } from './Legend';
import { SeatList } from './SeatList';
import { SeatMap } from './SeatMap';
import { SelectionSummary } from './SelectionSummary';
import { validateVenue } from './schema';
import {
  describeSeat,
  getInvalidSeatIds,
  indexVenue,
  rejectionMessage,
  toggleSeat,
} from './selection';
import type {
  AvailabilityBySeatId,
  SelectionChangeMeta,
  SelectionRejection,
  Venue,
} from './types';

export type SeatPickerView = 'map' | 'list';

export interface SeatPickerProps {
  /** Venue geometry. Validated before rendering unless `validate={false}`. */
  venue: Venue;
  /** Live availability supplied by the host. Missing seats are treated as unavailable. */
  availabilityBySeatId: AvailabilityBySeatId;
  /** The selection. The picker is fully controlled — the parent owns these IDs. */
  selectedSeatIds: readonly string[];
  /** Fired synchronously when the user selects, deselects or clears seats. */
  onSelectionChange: (nextSeatIds: string[], meta: SelectionChangeMeta) => void;
  /** Maximum number of seats. Further attempts are refused with a visible reason. */
  maxSelection?: number;
  /**
   * Fired after render when one or more selected seats become unavailable.
   * `newlyInvalidSeatIds` lists only seats that just became invalid; `allInvalidSeatIds`
   * lists every invalid seat still in the selection. The picker never removes them itself.
   */
  onSelectionInvalidated?: (newlyInvalidSeatIds: string[], allInvalidSeatIds: string[]) => void;
  /** Fired when a selection attempt is refused (cap reached, seat unavailable). */
  onSelectionRejected?: (rejection: SelectionRejection) => void;

  /** Controlled active section (`null` = all sections). */
  activeSectionId?: string | null;
  /** Initial section when uncontrolled. Defaults to all sections. */
  defaultSectionId?: string | null;
  onActiveSectionChange?: (sectionId: string | null) => void;

  /** Controlled view on narrow containers. On wide containers both views are shown side by side. */
  view?: SeatPickerView;
  defaultView?: SeatPickerView;
  onViewChange?: (view: SeatPickerView) => void;

  /** Show the built-in summary (count, total, remove). Default true. */
  showSummary?: boolean;
  /** Show the legend. Default true. */
  showLegend?: boolean;
  /** Validate the venue JSON before rendering. Default true. */
  validate?: boolean;
  /** Let a plain mouse wheel zoom the map. Default false (Ctrl/⌘ + wheel zooms). */
  wheelZoomWithoutModifier?: boolean;
  /** BCP 47 locale for prices. Defaults to the browser locale. */
  locale?: string;
  className?: string;
  /** Rendered inside the summary under the total — typically a "Continue" button. */
  summaryFooter?: ReactNode;
}

/**
 * The complete picker: section selector, legend, map + list views sharing one
 * selection, a live region for announcements and an optional summary.
 */
export function SeatPicker(props: SeatPickerProps) {
  const {
    venue,
    availabilityBySeatId,
    selectedSeatIds,
    onSelectionChange,
    maxSelection,
    onSelectionInvalidated,
    onSelectionRejected,
    showSummary = true,
    showLegend = true,
    validate = true,
    wheelZoomWithoutModifier,
    locale,
    className,
    summaryFooter,
  } = props;

  const validation = useMemo(() => (validate ? validateVenue(venue) : null), [validate, venue]);
  const index = useMemo(() => indexVenue(venue), [venue]);
  const baseId = useId();

  // --- section (controlled or uncontrolled) ---
  const [innerSection, setInnerSection] = useState<string | null>(props.defaultSectionId ?? null);
  const activeSectionId = props.activeSectionId !== undefined ? props.activeSectionId : innerSection;
  const setSection = (id: string | null) => {
    if (props.activeSectionId === undefined) setInnerSection(id);
    props.onActiveSectionChange?.(id);
  };

  // --- view (controlled or uncontrolled) ---
  const [innerView, setInnerView] = useState<SeatPickerView>(props.defaultView ?? 'map');
  const view = props.view ?? innerView;
  const setView = (v: SeatPickerView) => {
    if (props.view === undefined) setInnerView(v);
    props.onViewChange?.(v);
  };

  // --- announcements ---
  const [message, setMessage] = useState<{ text: string; kind: 'rejection' | 'invalid' } | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const countText = (n: number) =>
    maxSelection !== undefined && Number.isFinite(maxSelection) ? `${n} of ${maxSelection} seats selected.` : `${n} selected.`;

  // Keep the latest props in refs so stable callbacks see fresh values.
  const latest = useRef({ selectedSeatIds, availabilityBySeatId, maxSelection, onSelectionChange, onSelectionRejected });
  latest.current = { selectedSeatIds, availabilityBySeatId, maxSelection, onSelectionChange, onSelectionRejected };

  const activate = useCallback(
    (seatId: string, source: SelectionChangeMeta['source']) => {
      const { selectedSeatIds: sel, availabilityBySeatId: avail, maxSelection: max } = latest.current;
      const result = toggleSeat(sel, seatId, { availability: avail, maxSelection: max, index });
      const ref = index.byId.get(seatId);
      if (!result.ok) {
        const text = rejectionMessage(result.reason, ref, max);
        setMessage({ text, kind: 'rejection' });
        latest.current.onSelectionRejected?.({ seatId, reason: result.reason, message: text });
        return;
      }
      setMessage((m) => (m?.kind === 'rejection' ? null : m));
      const name = ref ? describeSeat(ref) : seatId;
      setAnnouncement(`${result.action === 'select' ? 'Selected' : 'Removed'} ${name}. ${countText(result.nextIds.length)}`);
      latest.current.onSelectionChange(result.nextIds, { action: result.action, seatId, source });
    },
    [index],
  );

  const onMapActivate = useCallback((id: string) => activate(id, 'map'), [activate]);
  const onListActivate = useCallback((id: string) => activate(id, 'list'), [activate]);

  // --- invalidation: detect seats that became unavailable while selected ---
  const invalidIds = useMemo(
    () => getInvalidSeatIds(selectedSeatIds, availabilityBySeatId, index),
    [selectedSeatIds, availabilityBySeatId, index],
  );
  const prevInvalid = useRef<string[]>([]);
  const invalidKey = invalidIds.join('\u0000');
  const onInvalidatedRef = useRef(onSelectionInvalidated);
  onInvalidatedRef.current = onSelectionInvalidated;
  useEffect(() => {
    const newly = invalidIds.filter((id) => !prevInvalid.current.includes(id));
    prevInvalid.current = invalidIds;
    if (newly.length === 0) {
      if (invalidIds.length === 0) setMessage((m) => (m?.kind === 'invalid' ? null : m));
      return;
    }
    const names = newly.map((id) => {
      const ref = index.byId.get(id);
      return ref ? describeSeat(ref) : id;
    });
    const text = `${names.join('; ')} ${newly.length === 1 ? 'is' : 'are'} no longer available. Remove ${newly.length === 1 ? 'it' : 'them'} to continue.`;
    setMessage({ text, kind: 'invalid' });
    setAnnouncement(text);
    onInvalidatedRef.current?.(newly, invalidIds);
  }, [invalidKey]);

  if (validation && !validation.ok) {
    return (
      <div className="rsk-picker rsk-picker--error" role="alert" data-rsk="picker">
        <p>
          <strong>This venue could not be displayed.</strong> The venue data has {validation.issues.length}{' '}
          {validation.issues.length === 1 ? 'problem' : 'problems'}:
        </p>
        <ul>
          {validation.issues.slice(0, 20).map((issue, i) => (
            <li key={i}>
              <code>{issue.path || '(root)'}</code>: {issue.message}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const shared = { venue, availabilityBySeatId, selectedSeatIds, activeSectionId, index, locale };
  const sectionSelectId = `${baseId}-section`;

  return (
    <div className={['rsk-picker', className].filter(Boolean).join(' ')} data-rsk="picker">
      <div className="rsk-picker__toolbar">
        <label className="rsk-field" htmlFor={sectionSelectId}>
          <span className="rsk-field__label">Section</span>
          <select
            id={sectionSelectId}
            className="rsk-select"
            value={activeSectionId ?? ''}
            onChange={(e) => setSection(e.target.value || null)}
          >
            <option value="">All sections</option>
            {venue.sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <div className="rsk-tabs" role="group" aria-label="View">
          {(['map', 'list'] as const).map((v) => (
            <button key={v} type="button" className="rsk-tab" aria-pressed={view === v} onClick={() => setView(v)}>
              {v === 'map' ? 'Map' : 'List'}
            </button>
          ))}
        </div>
      </div>

      {showLegend && <Legend venue={venue} locale={locale} />}

      <p className="rsk-message" data-kind={message?.kind} role="status" aria-live="polite" data-testid="rsk-message">
        {message?.text}
      </p>
      <div className="rsk-sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      <div className="rsk-picker__body">
        <div className="rsk-picker__views">
          <div className="rsk-picker__panel" data-panel="map" data-active={view === 'map'}>
            <SeatMap {...shared} onSeatActivate={onMapActivate} wheelZoomWithoutModifier={wheelZoomWithoutModifier} />
          </div>
          <div className="rsk-picker__panel" data-panel="list" data-active={view === 'list'}>
            <SeatList {...shared} onSeatActivate={onListActivate} />
          </div>
        </div>
        {showSummary && (
          <SelectionSummary
            venue={venue}
            index={index}
            availabilityBySeatId={availabilityBySeatId}
            selectedSeatIds={selectedSeatIds}
            maxSelection={maxSelection}
            locale={locale}
            onRemove={(id) => {
              const next = selectedSeatIds.filter((s) => s !== id);
              const ref = index.byId.get(id);
              setAnnouncement(`Removed ${ref ? describeSeat(ref) : id}. ${countText(next.length)}`);
              if (message?.kind === 'rejection') setMessage(null);
              onSelectionChange(next, { action: 'deselect', seatId: id, source: 'summary' });
            }}
            onClear={() => {
              setAnnouncement('Selection cleared.');
              setMessage(null);
              onSelectionChange([], { action: 'clear', source: 'summary' });
            }}
          >
            {summaryFooter}
          </SelectionSummary>
        )}
      </div>
    </div>
  );
}
