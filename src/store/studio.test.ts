import { findRow, reshapeRow, setSeatTier } from '../core/commands';
import { serializeVenue } from '../core/schema';
import { buildLanternHall } from '../seed/lanternHall';
import { STORAGE_KEY, useStudio } from './studio';

const reset = () => {
  useStudio.setState({ venue: buildLanternHall(), history: { past: [], future: [] }, selection: [], previewSelection: [] });
};

describe('studio store', () => {
  beforeEach(reset);

  it('undoing a bulk row operation restores the original coordinates and price assignments', () => {
    const original = structuredClone(findRow(useStudio.getState().venue, 'stalls-f')!.row);
    const ids = original.seats.map((s) => s.id);
    const { run } = useStudio.getState();
    run('Bend and reprice row F', (v) => setSeatTier(reshapeRow(v, 'stalls-f', { curve: -60, spacing: 34 }), ids, 'value'));

    const changed = findRow(useStudio.getState().venue, 'stalls-f')!.row;
    expect(changed.seats.map((s) => [s.x, s.y])).not.toEqual(original.seats.map((s) => [s.x, s.y]));
    expect(new Set(changed.seats.map((s) => s.priceTierId))).toEqual(new Set(['value']));

    useStudio.getState().undo();
    expect(findRow(useStudio.getState().venue, 'stalls-f')!.row).toEqual(original);

    useStudio.getState().redo();
    expect(findRow(useStudio.getState().venue, 'stalls-f')!.row).toEqual(changed);
  });

  it('coalesces slider drags into one undo step', () => {
    const { run } = useStudio.getState();
    for (const c of [10, 20, 30, 40]) run('Bend row F', (v) => reshapeRow(v, 'stalls-f', { curve: c }), undefined, { coalesce: true });
    expect(useStudio.getState().history.past).toHaveLength(1);
    useStudio.getState().undo();
    expect(useStudio.getState().venue).toEqual(buildLanternHall());
  });

  it('keeps the current layout when an import fails', () => {
    const before = useStudio.getState().venue;
    const broken = structuredClone(before);
    broken.sections[0]!.rows[0]!.seats[1]!.id = broken.sections[0]!.rows[0]!.seats[0]!.id;
    const result = useStudio.getState().importJson(JSON.stringify(broken));
    expect(result.ok).toBe(false);
    expect(useStudio.getState().venue).toBe(before);
    expect(useStudio.getState().history.past).toHaveLength(0);
  });

  it('imports a valid venue as one undoable step', () => {
    const before = useStudio.getState().venue;
    const other = { ...structuredClone(before), id: 'copy', name: 'Copy Hall' };
    const result = useStudio.getState().importJson(serializeVenue(other));
    expect(result).toMatchObject({ ok: true, source: 'venue' });
    expect(useStudio.getState().venue.name).toBe('Copy Hall');
    useStudio.getState().undo();
    expect(useStudio.getState().venue).toBe(before);
  });

  it('drops selected seats that no longer exist after undo', () => {
    const { run } = useStudio.getState();
    run('Draw', (v) => ({ ...v, sections: v.sections.map((s, i) => (i === 0 ? { ...s, rows: [...s.rows, { id: 'x', label: 'X', seats: [{ id: 'x-1', label: '1', x: 1, y: 1, priceTierId: 'value' }] }] } : s)) }), ['x-1']);
    expect(useStudio.getState().selection).toEqual(['x-1']);
    useStudio.getState().undo();
    expect(useStudio.getState().selection).toEqual([]);
  });

  it('persists the venue and ignores a corrupt save on rehydrate', async () => {
    useStudio.getState().run('Rename', (v) => ({ ...v, name: 'Saved Hall' }));
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(saved.state.venue.name).toBe('Saved Hall');

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ state: { venue: { schemaVersion: 1, sections: 'nope' } }, version: 1 }));
    reset();
    await useStudio.persist.rehydrate();
    expect(useStudio.getState().venue.name).toBe('The Lantern Hall');
  });
});
