import type { SeatStatus } from './types';

/**
 * Status glyphs drawn inside a seat. Each status has its own mark so the map
 * is readable without colour (WCAG 1.4.1 Use of Color):
 *
 * - available   → empty outline
 * - selected    → check mark
 * - unavailable → cross
 * - invalid     → exclamation mark
 */
export function SeatGlyph({ status, r }: { status: SeatStatus; r: number }) {
  const s = r * 0.5;
  switch (status) {
    case 'selected':
      return (
        <path
          className="rsk-seat__glyph"
          d={`M ${-s} 0 L ${-s * 0.25} ${s * 0.75} L ${s} ${-s * 0.7}`}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'unavailable':
      return (
        <path
          className="rsk-seat__glyph"
          d={`M ${-s * 0.7} ${-s * 0.7} L ${s * 0.7} ${s * 0.7} M ${s * 0.7} ${-s * 0.7} L ${-s * 0.7} ${s * 0.7}`}
          fill="none"
          strokeLinecap="round"
        />
      );
    case 'invalid':
      return (
        <g className="rsk-seat__glyph">
          <path d={`M 0 ${-s} L 0 ${s * 0.2}`} fill="none" strokeLinecap="round" />
          <circle cx={0} cy={s * 0.75} r={r * 0.09} />
        </g>
      );
    default:
      return null;
  }
}

/** Glyph for the HTML list / legend, matching the SVG marks. */
export function StatusIcon({ status, wheelchair = false }: { status: SeatStatus; wheelchair?: boolean }) {
  const r = 10;
  return (
    <svg className="rsk-icon" data-status={status} viewBox="-12 -12 24 24" width="1em" height="1em" aria-hidden="true" focusable="false">
      {wheelchair ? (
        <rect className="rsk-seat__shape" x={-r} y={-r} width={r * 2} height={r * 2} rx={3} />
      ) : (
        <circle className="rsk-seat__shape" r={r} />
      )}
      <SeatGlyph status={status} r={r} />
    </svg>
  );
}
