import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Venue } from 'react-seatmap-kit/core';
import { emptyHistory, jumpTo, record, redo, undo, type History } from '../core/history';
import { parseVenue, parseVenueJson, type Issue } from '../core/schema';
import { allSeats } from '../core/commands';
import { buildLanternHall } from '../seed/lanternHall';

export type Tool = 'select' | 'row' | 'pan';
export type View = 'editor' | 'preview' | 'json';

export interface RowDefaults {
  sectionId: string;
  priceTierId: string;
  spacing: number;
  curve: number;
  grid: number;
  reverseNumbering: boolean;
}

export interface RunOptions {
  /**
   * Merge into the previous history entry when it has the same label and was
   * recorded less than a second ago. Used by sliders so one drag is one undo step.
   */
  coalesce?: boolean;
}

export type ImportResult = { ok: true; seats: number; source: 'venue' | 'studio-file' } | { ok: false; issues: Issue[] };

export interface StudioState {
  venue: Venue;
  history: History<Venue>;
  selection: string[];
  tool: Tool;
  view: View;
  rowDefaults: RowDefaults;
  /** Seat the buyer preview has selected; kept here so the editor can highlight it. */
  previewSelection: string[];

  /**
   * Apply a pure edit and record it for undo. `fn` gets the current venue and
   * returns the next one (or the same object for a no-op).
   */
  run: (label: string, fn: (venue: Venue) => Venue, nextSelection?: string[], opts?: RunOptions) => void;
  /** Replace the venue without recording, e.g. while dragging. */
  preview: (venue: Venue) => void;
  /** Record a finished gesture whose intermediate frames were applied with `preview`. */
  commit: (label: string, before: Venue) => void;
  undo: () => void;
  redo: () => void;
  jumpTo: (index: number) => void;

  select: (ids: string[]) => void;
  toggleSelect: (id: string) => void;
  clearSelection: () => void;
  setTool: (tool: Tool) => void;
  setView: (view: View) => void;
  setRowDefaults: (patch: Partial<RowDefaults>) => void;
  setPreviewSelection: (ids: string[]) => void;

  /** Validate and load JSON. On failure the current venue is left exactly as it was. */
  importJson: (text: string) => ImportResult;
  /** Load a parsed venue as one undoable step. */
  loadVenue: (venue: Venue, label: string) => void;
  resetToSeed: () => void;
}

export const STORAGE_KEY = 'seatmap-studio:v1';

const defaultsFor = (venue: Venue, prev?: RowDefaults): RowDefaults => ({
  sectionId: venue.sections.some((s) => s.id === prev?.sectionId) ? prev!.sectionId : venue.sections[0]!.id,
  priceTierId: venue.priceTiers.some((t) => t.id === prev?.priceTierId) ? prev!.priceTierId : venue.priceTiers[0]!.id,
  spacing: prev?.spacing ?? 26,
  curve: prev?.curve ?? 24,
  grid: prev?.grid ?? 5,
  reverseNumbering: prev?.reverseNumbering ?? false,
});

/** Keep only selected IDs that still exist after an edit, undo or import. */
function prune(venue: Venue, ids: readonly string[]): string[] {
  if (ids.length === 0) return ids as string[];
  const live = new Set(allSeats(venue).map((s) => s.id));
  const kept = ids.filter((id) => live.has(id));
  return kept.length === ids.length ? (ids as string[]) : kept;
}

export const useStudio = create<StudioState>()(
  persist(
    (set, get) => {
      const seed = buildLanternHall();
      return {
        venue: seed,
        history: emptyHistory<Venue>(),
        selection: [],
        tool: 'select',
        view: 'editor',
        rowDefaults: defaultsFor(seed),
        previewSelection: [],

        run: (label, fn, nextSelection, opts) => {
          const { venue, history, selection, rowDefaults } = get();
          const next = fn(venue);
          if (next === venue) return;
          const last = history.past[history.past.length - 1];
          const merge = opts?.coalesce && last && last.label === label && Date.now() - last.at < 1000;
          set({
            venue: next,
            history: merge
              ? { past: [...history.past.slice(0, -1), { ...last, after: next, at: Date.now() }], future: [] }
              : record(history, label, venue, next),
            selection: prune(next, nextSelection ?? selection),
            rowDefaults: defaultsFor(next, rowDefaults),
          });
        },
        preview: (venue) => set({ venue }),
        commit: (label, before) => {
          const { venue, history } = get();
          set({ history: record(history, label, before, venue) });
        },
        undo: () => {
          const r = undo(get().history);
          if (!r) return;
          set((s) => ({
            venue: r.doc,
            history: r.history,
            selection: prune(r.doc, s.selection),
            rowDefaults: defaultsFor(r.doc, s.rowDefaults),
          }));
        },
        redo: () => {
          const r = redo(get().history);
          if (!r) return;
          set((s) => ({
            venue: r.doc,
            history: r.history,
            selection: prune(r.doc, s.selection),
            rowDefaults: defaultsFor(r.doc, s.rowDefaults),
          }));
        },
        jumpTo: (index) => {
          const { history, venue } = get();
          const r = jumpTo(history, index, venue);
          set((s) => ({
            venue: r.doc,
            history: r.history,
            selection: prune(r.doc, s.selection),
            rowDefaults: defaultsFor(r.doc, s.rowDefaults),
          }));
        },

        select: (ids) => set({ selection: [...new Set(ids)] }),
        toggleSelect: (id) =>
          set((s) => ({
            selection: s.selection.includes(id) ? s.selection.filter((x) => x !== id) : [...s.selection, id],
          })),
        clearSelection: () => set({ selection: [] }),
        setTool: (tool) => set({ tool }),
        setView: (view) => set({ view }),
        setRowDefaults: (patch) => set((s) => ({ rowDefaults: { ...s.rowDefaults, ...patch } })),
        setPreviewSelection: (ids) => set({ previewSelection: ids }),

        importJson: (text) => {
          const result = parseVenueJson(text);
          if (!result.ok) return { ok: false, issues: result.issues };
          get().loadVenue(result.venue, `Import "${result.venue.name}"`);
          return { ok: true, seats: allSeats(result.venue).length, source: result.source };
        },
        loadVenue: (venue, label) => {
          const { venue: before, history, rowDefaults } = get();
          set({
            venue,
            history: record(history, label, before, venue),
            selection: [],
            previewSelection: [],
            rowDefaults: defaultsFor(venue, rowDefaults),
          });
        },
        resetToSeed: () => get().loadVenue(buildLanternHall(), 'Reset to The Lantern Hall'),
      };
    },
    {
      name: STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      // Only the document and editor preferences survive a reload; undo history is per session.
      partialize: (s) => ({ venue: s.venue, rowDefaults: s.rowDefaults }),
      merge: (persisted, current) => {
        const saved = persisted as Partial<Pick<StudioState, 'venue' | 'rowDefaults'>> | undefined;
        const parsed = saved?.venue ? parseVenue(saved.venue) : null;
        // A corrupt or hand-edited save never replaces the working seed.
        if (!parsed?.ok) return current;
        return { ...current, venue: parsed.venue, rowDefaults: defaultsFor(parsed.venue, saved?.rowDefaults) };
      },
    },
  ),
);

/** Index of seat ID → seat, row and section, memoised per venue object. */
const indexCache = new WeakMap<Venue, Map<string, { sectionId: string; rowId: string }>>();
export function seatIndex(venue: Venue) {
  let idx = indexCache.get(venue);
  if (!idx) {
    idx = new Map();
    for (const s of venue.sections) for (const r of s.rows) for (const seat of r.seats) idx.set(seat.id, { sectionId: s.id, rowId: r.id });
    indexCache.set(venue, idx);
  }
  return idx;
}
