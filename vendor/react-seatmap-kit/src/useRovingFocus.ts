import { useCallback, useRef, useState, type KeyboardEvent } from 'react';
import { neighbourSeat } from './selection';
import type { SeatRef } from './types';

const KEY_TO_DIRECTION = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
} as const;

/**
 * Roving tabindex shared by the map and the list: the whole seat grid is a
 * single Tab stop, arrow keys move between seats, Home/End jump to the ends
 * of the row, Enter/Space toggle.
 */
export function useRovingFocus<E extends Element & { focus: () => void }>(
  refs: readonly SeatRef[],
  preferredId: string | undefined,
  onActivate: (seatId: string) => void,
) {
  const [focusedId, setFocusedId] = useState<string | undefined>(undefined);
  const elements = useRef(new Map<string, E>());

  const tabStopId =
    focusedId && refs.some((r) => r.seat.id === focusedId) ? focusedId : (preferredId ?? refs[0]?.seat.id);

  const register = useCallback(
    (id: string) => (el: E | null) => {
      if (el) elements.current.set(id, el);
      else elements.current.delete(id);
    },
    [],
  );

  const moveTo = useCallback((id: string | undefined) => {
    if (!id) return;
    setFocusedId(id);
    elements.current.get(id)?.focus();
  }, []);

  const onKeyDown = useCallback(
    (seatId: string) => (event: KeyboardEvent) => {
      const dir = KEY_TO_DIRECTION[event.key as keyof typeof KEY_TO_DIRECTION];
      if (dir) {
        event.preventDefault();
        moveTo(neighbourSeat(refs, seatId, dir));
        return;
      }
      if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        const from = refs.find((r) => r.seat.id === seatId);
        const row = refs.filter((r) => r.row.id === from?.row.id).sort((a, b) => a.seat.x - b.seat.x);
        moveTo((event.key === 'Home' ? row[0] : row[row.length - 1])?.seat.id);
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onActivate(seatId);
      }
    },
    [refs, moveTo, onActivate],
  );

  const onFocus = useCallback((seatId: string) => () => setFocusedId(seatId), []);

  return { tabStopId, register, onKeyDown, onFocus };
}
