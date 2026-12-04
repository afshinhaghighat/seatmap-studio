import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { select } from 'd3-selection';
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import type { Bounds } from './selection';

export interface ViewportZoomOptions {
  /** Venue coordinate space (the SVG viewBox). */
  width: number;
  height: number;
  /** Minimum and maximum scale relative to the fitted view. */
  minScale?: number;
  maxScale?: number;
  /**
   * When false (default), a plain mouse wheel scrolls the page and only
   * Ctrl/⌘ + wheel (or a trackpad pinch, which browsers report as ctrl+wheel)
   * zooms the map. Set to true to let the wheel always zoom.
   */
  wheelZoomWithoutModifier?: boolean;
  /** Called when a plain wheel was ignored so the UI can show a hint. */
  onIgnoredWheel?: () => void;
}

export interface ViewportZoomApi {
  zoomIn: () => void;
  zoomOut: () => void;
  /** Fit the given bounds (venue units) into the viewport. Defaults to the full venue. */
  fit: (bounds?: Bounds) => void;
  /** Current transform; updates after every gesture ends. */
  transform: ZoomTransform;
}

/**
 * Wires `d3-zoom` to an `<svg>` and applies its transform to a viewport `<g>`.
 *
 * Ownership split (see docs/decisions/0001-d3-owns-viewport-gestures.md):
 * React renders every seat; D3 only owns pointer/wheel/touch gesture math and
 * writes a single `transform` attribute on the viewport group. That keeps
 * gestures smooth (no React re-render per frame) while seat state stays
 * declarative.
 */
export function useViewportZoom(
  svgRef: RefObject<SVGSVGElement | null>,
  viewportRef: RefObject<SVGGElement | null>,
  options: ViewportZoomOptions,
): ViewportZoomApi {
  const { width, height, minScale = 1, maxScale = 8, wheelZoomWithoutModifier = false } = options;
  const behaviourRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [transform, setTransform] = useState<ZoomTransform>(zoomIdentity);
  const onIgnoredWheelRef = useRef(options.onIgnoredWheel);
  onIgnoredWheelRef.current = options.onIgnoredWheel;

  useEffect(() => {
    const svg = svgRef.current;
    const viewport = viewportRef.current;
    if (!svg || !viewport) return;

    // Allow panning a little past the venue edges so edge seats can be centred.
    const pad = Math.max(width, height) * 0.25;
    const behaviour = d3zoom<SVGSVGElement, unknown>()
      .extent([
        [0, 0],
        [width, height],
      ])
      .scaleExtent([minScale, maxScale])
      .translateExtent([
        [-pad, -pad],
        [width + pad, height + pad],
      ])
      // A drag of more than 6px suppresses the click that would follow it,
      // so panning never selects a seat.
      .clickDistance(6)
      .tapDistance(10)
      .filter((event: Event & { button?: number; ctrlKey?: boolean; metaKey?: boolean; type: string }) => {
        if (event.type === 'wheel') {
          const allowed = wheelZoomWithoutModifier || !!event.ctrlKey || !!event.metaKey;
          if (!allowed) onIgnoredWheelRef.current?.();
          return allowed;
        }
        if (event.type === 'dblclick') return false; // double-tap would fight with seat taps
        return !event.button;
      })
      .on('zoom', (event: { transform: ZoomTransform }) => {
        viewport.setAttribute('transform', event.transform.toString());
      })
      .on('end', (event: { transform: ZoomTransform }) => setTransform(event.transform));

    const selection = select(svg);
    selection.call(behaviour);
    behaviourRef.current = behaviour;

    return () => {
      // Remove every listener d3-zoom registered (they live in the ".zoom" namespace).
      selection.on('.zoom', null);
      behaviourRef.current = null;
    };
  }, [svgRef, viewportRef, width, height, minScale, maxScale, wheelZoomWithoutModifier]);

  const apply = useCallback(
    (fn: (b: ZoomBehavior<SVGSVGElement, unknown>, sel: ReturnType<typeof select<SVGSVGElement, unknown>>) => void) => {
      const svg = svgRef.current;
      const b = behaviourRef.current;
      if (!svg || !b) return;
      fn(b, select(svg));
    },
    [svgRef],
  );

  const zoomIn = useCallback(
    () => apply((b, sel) => b.scaleBy(sel, 1.5)),
    [apply],
  );
  const zoomOut = useCallback(
    () => apply((b, sel) => b.scaleBy(sel, 1 / 1.5)),
    [apply],
  );
  const fit = useCallback(
    (bounds?: Bounds) =>
      apply((b, sel) => {
        if (!bounds) return b.transform(sel, zoomIdentity);
        const margin = 0.9;
        const k = Math.min(maxScale, Math.max(minScale, margin * Math.min(width / bounds.width, height / bounds.height)));
        const cx = bounds.x + bounds.width / 2;
        const cy = bounds.y + bounds.height / 2;
        const next = zoomIdentity.translate(width / 2, height / 2).scale(k).translate(-cx, -cy);
        b.transform(sel, next);
      }),
    [apply, width, height, minScale, maxScale],
  );

  return { zoomIn, zoomOut, fit, transform };
}
