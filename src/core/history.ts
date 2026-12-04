/**
 * Undo history as a list of named edits. Each entry keeps the document before
 * and after the edit. Because commands share untouched sections, rows and
 * seats, storing both snapshots costs little more than the changed rows.
 */
export interface HistoryEntry<T> {
  /** Human-readable name shown in the history panel, e.g. "Draw row C (14 seats)". */
  label: string;
  before: T;
  after: T;
  /** Milliseconds since epoch. */
  at: number;
}

export interface History<T> {
  past: HistoryEntry<T>[];
  future: HistoryEntry<T>[];
}

export const HISTORY_LIMIT = 200;

export const emptyHistory = <T>(): History<T> => ({ past: [], future: [] });

/** Record an edit. A new edit clears the redo stack. No-op edits are ignored. */
export function record<T>(history: History<T>, label: string, before: T, after: T, at = Date.now()): History<T> {
  if (before === after) return history;
  const past = [...history.past, { label, before, after, at }];
  if (past.length > HISTORY_LIMIT) past.splice(0, past.length - HISTORY_LIMIT);
  return { past, future: [] };
}

export function undo<T>(history: History<T>): { history: History<T>; doc: T } | null {
  const entry = history.past[history.past.length - 1];
  if (!entry) return null;
  return {
    history: { past: history.past.slice(0, -1), future: [entry, ...history.future] },
    doc: entry.before,
  };
}

export function redo<T>(history: History<T>): { history: History<T>; doc: T } | null {
  const entry = history.future[0];
  if (!entry) return null;
  return {
    history: { past: [...history.past, entry], future: history.future.slice(1) },
    doc: entry.after,
  };
}

/** Undo or redo until `past.length === index`. */
export function jumpTo<T>(history: History<T>, index: number, current: T): { history: History<T>; doc: T } {
  let h = history;
  let doc = current;
  while (h.past.length > index) {
    const r = undo(h);
    if (!r) break;
    h = r.history;
    doc = r.doc;
  }
  while (h.past.length < index) {
    const r = redo(h);
    if (!r) break;
    h = r.history;
    doc = r.doc;
  }
  return { history: h, doc };
}
