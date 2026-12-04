import { useEffect } from 'react';
import { allSeats, deleteSeats, duplicateRow, findSeat, fullySelectedRows, moveSeats } from '../core/commands';
import { useStudio } from '../store/studio';
import type { CanvasHandle } from './Canvas';

export const SHORTCUTS: [string, string][] = [
  ['V', 'Select and move'],
  ['R', 'Draw row'],
  ['H / hold Space', 'Pan'],
  ['Shift + click', 'Add or remove a seat from the selection'],
  ['Double-click seat', 'Select its whole row'],
  ['Arrows', 'Nudge 1 unit (Shift: 10)'],
  ['⌘/Ctrl + Z', 'Undo'],
  ['⌘/Ctrl + Shift + Z', 'Redo'],
  ['⌘/Ctrl + A', 'Select every seat'],
  ['⌘/Ctrl + D', 'Duplicate the selected row'],
  ['Delete', 'Delete selected seats'],
  ['Esc', 'Clear selection'],
  ['+ / − / 0', 'Zoom in, out, fit'],
];

/** Editor keyboard shortcuts. Ignored while typing in a field. */
export function useShortcuts(canvas: CanvasHandle | null, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let nudge: { before: ReturnType<typeof useStudio.getState>['venue']; timer: number } | null = null;

    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
      const s = useStudio.getState();
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (mod && (key === 'z' || key === 'y') && nudge) {
        // Finish a pending nudge first so it becomes its own undo step.
        window.clearTimeout(nudge.timer);
        s.commit('Nudge seats', nudge.before);
        nudge = null;
      }
      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        s.redo();
        return;
      }
      if (mod && key === 'a') {
        e.preventDefault();
        s.select(allSeats(s.venue).map((x) => x.id));
        return;
      }
      if (mod && key === 'd') {
        e.preventDefault();
        const rows = fullySelectedRows(s.venue, new Set(s.selection));
        if (rows.length === 1) {
          const res = duplicateRow(s.venue, rows[0]!, 0, 32);
          s.run('Duplicate row', () => res.venue, res.seatIds);
        }
        return;
      }
      if (mod) return;

      if (key === 'v') s.setTool('select');
      else if (key === 'r') s.setTool('row');
      else if (key === 'h') s.setTool('pan');
      else if (key === 'escape') {
        s.clearSelection();
        if (s.tool !== 'select') s.setTool('select');
      } else if ((key === 'delete' || key === 'backspace') && s.selection.length > 0) {
        e.preventDefault();
        const n = s.selection.length;
        const first = findSeat(s.venue, s.selection[0]!);
        s.run(n === 1 && first ? `Delete seat ${first.row.label}${first.seat.label}` : `Delete ${n} seats`, (v) => deleteSeats(v, s.selection), []);
      } else if (key === '+' || key === '=') canvas?.zoomBy(1.25);
      else if (key === '-' || key === '_') canvas?.zoomBy(0.8);
      else if (key === '0') canvas?.fit();
      else if (key.startsWith('arrow') && s.selection.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = key === 'arrowleft' ? -step : key === 'arrowright' ? step : 0;
        const dy = key === 'arrowup' ? -step : key === 'arrowdown' ? step : 0;
        // A burst of arrow presses becomes one undo step.
        if (!nudge) nudge = { before: s.venue, timer: 0 };
        window.clearTimeout(nudge.timer);
        s.preview(moveSeats(useStudio.getState().venue, s.selection, dx, dy));
        nudge.timer = window.setTimeout(() => {
          const n = useStudio.getState().selection.length;
          useStudio.getState().commit(n === 1 ? 'Nudge seat' : `Nudge ${n} seats`, nudge!.before);
          nudge = null;
        }, 500);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canvas, enabled]);
}
