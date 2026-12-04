import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { Venue } from 'react-seatmap-kit/core';
import { addRow, findSeat, moveSeats } from '../core/commands';
import { layoutRow, pointInRect, rectFromPoints, snap, snapPoint, type Point, type Rect } from '../core/geometry';
import { useStudio } from '../store/studio';
import { tierColor } from './tierColor';

interface Camera {
  x: number;
  y: number;
  /** Screen pixels per venue unit. */
  k: number;
}

type Gesture =
  | { kind: 'pan'; startClient: Point; startCam: Camera }
  | { kind: 'move'; start: Point; before: Venue; anchor: Point; ids: string[]; moved: boolean }
  | { kind: 'marquee'; start: Point; current: Point; additive: boolean; base: string[] }
  | { kind: 'row'; start: Point; current: Point };

const MIN_K = 0.25;
const MAX_K = 8;

export interface CanvasHandle {
  zoomBy: (factor: number) => void;
  fit: () => void;
}

export function Canvas({ onReady }: { onReady?: (api: CanvasHandle) => void }) {
  const venue = useStudio((s) => s.venue);
  const selection = useStudio((s) => s.selection);
  const tool = useStudio((s) => s.tool);
  const rowDefaults = useStudio((s) => s.rowDefaults);
  const previewSelection = useStudio((s) => s.previewSelection);

  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [cam, setCam] = useState<Camera>({ x: 0, y: 0, k: 1 });
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const [cursor, setCursor] = useState<Point | null>(null);
  const fitted = useRef(false);
  // Pointer capture retargets dblclick to the <svg>, so remember the seat under the last press.
  const lastPressedSeat = useRef<string | null>(null);

  const selected = useMemo(() => new Set(selection), [selection]);
  const buyerPicked = useMemo(() => new Set(previewSelection), [previewSelection]);
  const r = venue.seatRadius ?? 10;

  // ── Camera ──────────────────────────────────────────────────────────────
  const fit = useCallback(() => {
    const pad = 28;
    // Leave room for the guided tour card when it sits over the canvas.
    const tour = svgRef.current?.parentElement?.parentElement?.querySelector('.tour');
    const inset = tour && size.w > 900 ? tour.getBoundingClientRect().width + 24 : 0;
    const w = size.w - inset;
    const k = Math.min(w / (venue.viewBox.width + pad * 2), size.h / (venue.viewBox.height + pad * 2));
    setCam({
      k,
      x: venue.viewBox.width / 2 - (inset + w / 2) / k,
      y: venue.viewBox.height / 2 - size.h / k / 2,
    });
  }, [size, venue.viewBox.width, venue.viewBox.height]);

  useLayoutEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setSize({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!fitted.current && size.w > 0) {
      fit();
      fitted.current = true;
    }
  }, [fit, size.w]);

  // Refit when a different venue is loaded (import, reset).
  const venueId = venue.id;
  useEffect(() => {
    fitted.current = false;
  }, [venueId, venue.viewBox.width, venue.viewBox.height]);

  const zoomAt = useCallback((factor: number, screen: Point) => {
    setCam((c) => {
      const k = Math.min(MAX_K, Math.max(MIN_K, c.k * factor));
      const vx = c.x + screen.x / c.k;
      const vy = c.y + screen.y / c.k;
      return { k, x: vx - screen.x / k, y: vy - screen.y / k };
    });
  }, []);

  useEffect(() => {
    onReady?.({ zoomBy: (f) => zoomAt(f, { x: size.w / 2, y: size.h / 2 }), fit });
  }, [onReady, zoomAt, fit, size]);

  // Wheel: pinch / Ctrl+wheel zooms, plain wheel pans (trackpads).
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        zoomAt(Math.exp(-e.deltaY * 0.01), { x: e.clientX - rect.left, y: e.clientY - rect.top });
      } else {
        setCam((c) => ({ ...c, x: c.x + e.deltaX / c.k, y: c.y + e.deltaY / c.k }));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  // Hold Space to pan with any tool.
  useEffect(() => {
    const isField = (t: EventTarget | null) => t instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isField(e.target)) {
        e.preventDefault();
        setSpaceDown(true);
      }
    };
    const up = (e: KeyboardEvent) => e.code === 'Space' && setSpaceDown(false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const toVenue = useCallback(
    (e: { clientX: number; clientY: number }): Point => {
      const rect = svgRef.current!.getBoundingClientRect();
      return { x: cam.x + (e.clientX - rect.left) / cam.k, y: cam.y + (e.clientY - rect.top) / cam.k };
    },
    [cam],
  );

  // ── Pointer gestures ────────────────────────────────────────────────────
  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    svgRef.current?.setPointerCapture(e.pointerId);
    const p = toVenue(e);
    const state = useStudio.getState();

    if (e.button === 1 || tool === 'pan' || spaceDown) {
      setGesture({ kind: 'pan', startClient: { x: e.clientX, y: e.clientY }, startCam: cam });
      return;
    }

    if (tool === 'row') {
      const start = snapPoint(p, rowDefaults.grid);
      setGesture({ kind: 'row', start, current: start });
      return;
    }

    const seatEl = (e.target as Element).closest('[data-seat-id]');
    const seatId = seatEl?.getAttribute('data-seat-id');
    lastPressedSeat.current = seatId ?? null;
    if (seatId) {
      let ids = state.selection;
      if (e.shiftKey || e.metaKey || e.ctrlKey) {
        state.toggleSelect(seatId);
        return;
      }
      if (!ids.includes(seatId)) {
        ids = [seatId];
        state.select(ids);
      }
      const seat = findSeat(state.venue, seatId)!.seat;
      setGesture({ kind: 'move', start: p, before: state.venue, anchor: { x: seat.x, y: seat.y }, ids, moved: false });
      return;
    }

    setGesture({ kind: 'marquee', start: p, current: p, additive: e.shiftKey, base: e.shiftKey ? state.selection : [] });
    if (!e.shiftKey) state.clearSelection();
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const p = toVenue(e);
    setCursor(p);
    if (!gesture) return;
    const state = useStudio.getState();
    switch (gesture.kind) {
      case 'pan': {
        const dx = (e.clientX - gesture.startClient.x) / gesture.startCam.k;
        const dy = (e.clientY - gesture.startClient.y) / gesture.startCam.k;
        setCam({ ...gesture.startCam, x: gesture.startCam.x - dx, y: gesture.startCam.y - dy });
        break;
      }
      case 'move': {
        let dx = p.x - gesture.start.x;
        let dy = p.y - gesture.start.y;
        if (e.shiftKey) {
          if (Math.abs(dx) > Math.abs(dy)) dy = 0;
          else dx = 0;
        }
        // Snap the grabbed seat to the grid; the rest of the selection follows rigidly.
        const g = state.rowDefaults.grid;
        dx = snap(gesture.anchor.x + dx, g) - gesture.anchor.x;
        dy = snap(gesture.anchor.y + dy, g) - gesture.anchor.y;
        const moved = gesture.moved || Math.hypot(p.x - gesture.start.x, p.y - gesture.start.y) * cam.k > 3;
        if (moved) state.preview(moveSeats(gesture.before, gesture.ids, dx, dy));
        if (moved !== gesture.moved) setGesture({ ...gesture, moved });
        break;
      }
      case 'marquee': {
        setGesture({ ...gesture, current: p });
        const rect = rectFromPoints(gesture.start, p);
        const inside: string[] = [];
        for (const s of venue.sections) for (const row of s.rows) for (const seat of row.seats) if (pointInRect(seat, rect)) inside.push(seat.id);
        state.select([...gesture.base, ...inside]);
        break;
      }
      case 'row': {
        let current = snapPoint(p, rowDefaults.grid);
        if (e.shiftKey) current = { x: current.x, y: gesture.start.y };
        setGesture({ ...gesture, current });
        break;
      }
    }
  };

  const onPointerUp = () => {
    if (!gesture) return;
    const state = useStudio.getState();
    if (gesture.kind === 'move' && gesture.moved) {
      const n = gesture.ids.length;
      state.commit(n === 1 ? 'Move seat' : `Move ${n} seats`, gesture.before);
    }
    if (gesture.kind === 'row') {
      const len = Math.hypot(gesture.current.x - gesture.start.x, gesture.current.y - gesture.start.y);
      if (len >= rowDefaults.spacing * 0.75) {
        const res = addRow(state.venue, {
          sectionId: rowDefaults.sectionId,
          start: gesture.start,
          end: gesture.current,
          spacing: rowDefaults.spacing,
          curve: rowDefaults.curve,
          priceTierId: rowDefaults.priceTierId,
          reverseNumbering: rowDefaults.reverseNumbering,
        });
        const label = res.venue.sections.flatMap((s) => s.rows).find((r) => r.id === res.rowId)?.label ?? '';
        state.run(`Draw row ${label} (${res.seatIds.length} seats)`, () => res.venue, res.seatIds);
      }
    }
    setGesture(null);
  };

  const onDoubleClick = () => {
    const seatId = lastPressedSeat.current;
    if (!seatId || tool !== 'select') return;
    const found = findSeat(venue, seatId);
    if (found) useStudio.getState().select(found.row.seats.map((s) => s.id));
  };

  // ── Derived drawing data ────────────────────────────────────────────────
  const ghost = useMemo(() => {
    if (gesture?.kind !== 'row') return null;
    const [a, b] = gesture.start.x <= gesture.current.x ? [gesture.start, gesture.current] : [gesture.current, gesture.start];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 2) return { points: [gesture.start], a, b };
    return { points: layoutRow({ start: a, end: b, spacing: rowDefaults.spacing, curve: rowDefaults.curve }), a, b };
  }, [gesture, rowDefaults.spacing, rowDefaults.curve]);

  const marquee: Rect | null = gesture?.kind === 'marquee' ? rectFromPoints(gesture.start, gesture.current) : null;
  const showLabels = r * cam.k >= 9;
  const viewBox = `${cam.x} ${cam.y} ${size.w / cam.k} ${size.h / cam.k}`;
  const cursorClass =
    gesture?.kind === 'pan' ? 'is-panning' : tool === 'pan' || spaceDown ? 'is-pan' : tool === 'row' ? 'is-row' : 'is-select';

  return (
    <div className="canvas-wrap">
      <svg
        ref={svgRef}
        className={`canvas ${cursorClass}`}
        viewBox={viewBox}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => setGesture(null)}
        onPointerLeave={() => setCursor(null)}
        onDoubleClick={onDoubleClick}
        role="application"
        aria-label={`Venue canvas for ${venue.name}. Use the tool rail or keyboard shortcuts to edit.`}
        data-testid="canvas"
      >
        <defs>
          <pattern id="grid-minor" width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M 10 0 L 0 0 0 10" className="grid-minor" />
          </pattern>
          <pattern id="grid-major" width="50" height="50" patternUnits="userSpaceOnUse">
            <rect width="50" height="50" fill="url(#grid-minor)" />
            <path d="M 50 0 L 0 0 0 50" className="grid-major" />
          </pattern>
        </defs>

        <rect className="sheet-shadow" x={4} y={6} width={venue.viewBox.width} height={venue.viewBox.height} rx={6} />
        <rect className="sheet" x={0} y={0} width={venue.viewBox.width} height={venue.viewBox.height} rx={6} />
        <rect x={0} y={0} width={venue.viewBox.width} height={venue.viewBox.height} fill="url(#grid-major)" rx={6} pointerEvents="none" />

        {venue.stage && (
          <g className="stage" pointerEvents="none">
            <rect x={venue.stage.x} y={venue.stage.y} width={venue.stage.width} height={venue.stage.height} rx={8} />
            <text x={venue.stage.x + venue.stage.width / 2} y={venue.stage.y + venue.stage.height / 2} dominantBaseline="central" textAnchor="middle">
              {venue.stage.label ?? 'Stage'}
            </text>
          </g>
        )}

        {venue.sections.map((section) => (
          <g key={section.id} data-section-id={section.id}>
            {section.rows.map((row) => {
              const first = row.seats[0];
              const last = row.seats[row.seats.length - 1];
              const rowSelected = row.seats.length > 0 && row.seats.every((s) => selected.has(s.id));
              return (
                <g key={row.id} data-row-id={row.id} className={rowSelected ? 'row is-selected' : 'row'}>
                  {first && last && <RowLabels first={first} last={last} label={row.label} r={r} />}
                  {row.seats.map((seat) => {
                    const color = tierColor(venue, seat.priceTierId);
                    const isSel = selected.has(seat.id);
                    const wheelchair = seat.features?.includes('wheelchair');
                    const cls = ['seat', isSel && 'is-selected', buyerPicked.has(seat.id) && 'is-buyer-pick', seat.features?.includes('restricted-view') && 'is-restricted']
                      .filter(Boolean)
                      .join(' ');
                    return (
                      <g key={seat.id} data-seat-id={seat.id} className={cls} style={{ ['--tier' as string]: color }}>
                        <title>{`${section.name} · Row ${row.label} · Seat ${seat.label}`}</title>
                        {wheelchair ? (
                          <rect x={seat.x - r} y={seat.y - r} width={r * 2} height={r * 2} rx={r * 0.3} />
                        ) : (
                          <circle cx={seat.x} cy={seat.y} r={r} />
                        )}
                        {seat.features?.includes('companion') && <circle className="mark" cx={seat.x + r * 0.7} cy={seat.y - r * 0.7} r={r * 0.28} />}
                        {seat.features?.includes('aisle') && (
                          <line className="aisle-tick" x1={seat.x - r * 0.45} x2={seat.x + r * 0.45} y1={seat.y + r * 1.45} y2={seat.y + r * 1.45} />
                        )}
                        {showLabels && (
                          <text x={seat.x} y={seat.y} dominantBaseline="central" textAnchor="middle" fontSize={r * (seat.label.length > 2 ? 0.75 : 0.95)}>
                            {wheelchair ? '♿' : seat.label}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </g>
        ))}

        {ghost && (
          <g className="ghost" pointerEvents="none">
            <line x1={ghost.a.x} y1={ghost.a.y} x2={ghost.b.x} y2={ghost.b.y} />
            {ghost.points.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r={r} />
            ))}
            <g transform={`translate(${ghost.b.x + 14 / cam.k} ${ghost.b.y - 14 / cam.k}) scale(${1 / cam.k})`}>
              <rect className="ghost-tag" x={0} y={-22} width={86} height={26} rx={13} />
              <text x={43} y={-9} textAnchor="middle" dominantBaseline="central">
                {ghost.points.length} {ghost.points.length === 1 ? 'seat' : 'seats'}
              </text>
            </g>
          </g>
        )}

        {marquee && (
          <rect className="marquee" x={marquee.x} y={marquee.y} width={marquee.width} height={marquee.height} strokeWidth={1 / cam.k} pointerEvents="none" />
        )}
      </svg>

      <div className="canvas-hud" aria-hidden="true">
        <span>{Math.round(cam.k * 100)}%</span>
        {cursor && (
          <span>
            x {Math.round(cursor.x)} · y {Math.round(cursor.y)}
          </span>
        )}
      </div>
    </div>
  );
}

function RowLabels({ first, last, label, r }: { first: Point; last: Point; label: string; r: number }) {
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const off = r * 2.1;
  return (
    <g className="row-label" pointerEvents="none">
      <text x={first.x - ux * off} y={first.y - uy * off} dominantBaseline="central" textAnchor="middle" fontSize={r * 1.05}>
        {label}
      </text>
      {len > 1 && (
        <text x={last.x + ux * off} y={last.y + uy * off} dominantBaseline="central" textAnchor="middle" fontSize={r * 1.05}>
          {label}
        </text>
      )}
    </g>
  );
}
