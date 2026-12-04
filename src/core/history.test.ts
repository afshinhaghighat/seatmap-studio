import { emptyHistory, HISTORY_LIMIT, jumpTo, record, redo, undo } from './history';

describe('history', () => {
  it('undoes and redoes named edits', () => {
    let h = emptyHistory<string>();
    h = record(h, 'a', 'v0', 'v1');
    h = record(h, 'b', 'v1', 'v2');
    const u = undo(h)!;
    expect(u.doc).toBe('v1');
    const r = redo(u.history)!;
    expect(r.doc).toBe('v2');
    expect(r.history.past.map((e) => e.label)).toEqual(['a', 'b']);
  });

  it('clears redo when a new edit is recorded', () => {
    let h = record(emptyHistory<string>(), 'a', 'v0', 'v1');
    h = undo(h)!.history;
    h = record(h, 'c', 'v0', 'v3');
    expect(h.future).toEqual([]);
  });

  it('ignores no-op edits', () => {
    const h = record(emptyHistory<string>(), 'noop', 'same', 'same');
    expect(h.past).toEqual([]);
  });

  it('jumps across several steps', () => {
    let h = emptyHistory<number>();
    for (let i = 0; i < 5; i++) h = record(h, `step ${i}`, i, i + 1);
    const back = jumpTo(h, 1, 5);
    expect(back.doc).toBe(1);
    const fwd = jumpTo(back.history, 4, back.doc);
    expect(fwd.doc).toBe(4);
  });

  it('keeps at most HISTORY_LIMIT entries', () => {
    let h = emptyHistory<number>();
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) h = record(h, 's', i, i + 1);
    expect(h.past).toHaveLength(HISTORY_LIMIT);
    expect(h.past[0]!.before).toBe(20);
  });
});
