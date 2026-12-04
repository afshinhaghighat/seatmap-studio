import { useStudio } from '../store/studio';

const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** The undo stack as a list of named edits. Click any step to travel back or forward to it. */
export function HistoryPanel() {
  const past = useStudio((s) => s.history.past);
  const future = useStudio((s) => s.history.future);
  const jumpTo = useStudio((s) => s.jumpTo);

  return (
    <section className="card history" data-testid="history-panel">
      <header>
        <h3>History</h3>
        <span className="muted">{past.length} {past.length === 1 ? 'edit' : 'edits'}</span>
      </header>
      <ol className="history-list" reversed>
        {[...future].reverse().map((e, i) => (
          <li key={`f${future.length - i}`} className="is-future">
            <button type="button" onClick={() => jumpTo(past.length + future.length - i)}>
              <span>{e.label}</span>
              <time>{time(e.at)}</time>
            </button>
          </li>
        ))}
        {[...past].reverse().map((e, i) => (
          <li key={`p${past.length - i}`} className={i === 0 ? 'is-current' : undefined}>
            <button type="button" onClick={() => jumpTo(past.length - i)} aria-current={i === 0 ? 'step' : undefined}>
              <span>{e.label}</span>
              <time>{time(e.at)}</time>
            </button>
          </li>
        ))}
        <li className={past.length === 0 ? 'is-current origin' : 'origin'}>
          <button type="button" onClick={() => jumpTo(0)}>
            <span>Opened venue</span>
          </button>
        </li>
      </ol>
    </section>
  );
}
