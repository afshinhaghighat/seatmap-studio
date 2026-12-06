import { useState } from 'react';
import { findRow } from '../core/commands';
import { useStudio } from '../store/studio';
import { ArrowRight, Check, Sparkles, X } from 'lucide-react';

const KEY = 'seatmap-studio:tour';

interface Step {
  title: string;
  body: string;
  action: string;
  run: () => void;
}

function selectRow(rowId: string) {
  const s = useStudio.getState();
  const found = findRow(s.venue, rowId) ?? findRow(s.venue, s.venue.sections[0]?.rows[0]?.id ?? '');
  s.setTool('select');
  if (found) s.select(found.row.seats.map((x) => x.id));
}

const STEPS: Step[] = [
  {
    title: 'Draw a row',
    body: 'Drag across empty space. The ghost shows the seat count and curve before you let go.',
    action: 'Pick the row tool',
    run: () => useStudio.getState().setTool('row'),
  },
  {
    title: 'Adjust one seat',
    body: 'Click a seat to relabel it, change its tier or nudge it with the arrow keys.',
    action: 'Select seat E9',
    run: () => {
      const s = useStudio.getState();
      s.setTool('select');
      const row = findRow(s.venue, 'stalls-e')?.row;
      const seat = row?.seats[8] ?? row?.seats[0];
      if (seat) s.select([seat.id]);
    },
  },
  {
    title: 'Bend a whole row',
    body: 'Double-click any seat to grab its row, then drag the curve or spacing slider.',
    action: 'Select row G',
    run: () => selectRow('stalls-g'),
  },
  {
    title: 'Mark accessible seats',
    body: 'Wheelchair spaces render as squares in the editor and in the buyer map. Companion and step-free seats carry their own marks.',
    action: 'Select row K',
    run: () => selectRow('stalls-k'),
  },
  {
    title: 'Undo anything',
    body: 'Every edit is a named step in History. Undo a bulk change and coordinates and prices come back exactly.',
    action: 'Undo last edit',
    run: () => useStudio.getState().undo(),
  },
  {
    title: 'Export, break, re-import',
    body: 'Download the venue JSON, or try a broken sample: the import is rejected and your layout stays put.',
    action: 'Open import / export',
    run: () => useStudio.getState().setView('json'),
  },
  {
    title: 'Check the buyer view',
    body: 'The same JSON, rendered by React Seatmap Kit with simulated sales.',
    action: 'Open buyer preview',
    run: () => useStudio.getState().setView('preview'),
  },
];

function load(): { open: boolean; done: number[] } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (v && Array.isArray(v.done)) return v;
  } catch {
    /* ignore */
  }
  // Start collapsed on phones so the map is visible first.
  return { open: !window.matchMedia?.('(max-width: 860px)').matches, done: [] };
}

export function Tour() {
  const [state, setState] = useState(load);
  const save = (next: typeof state) => {
    setState(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  if (!state.open) {
    return (
      <button type="button" className="tour-pill" onClick={() => save({ ...state, open: true })}>
        <Sparkles size={15} aria-hidden /> Tour · {state.done.length}/{STEPS.length}
      </button>
    );
  }

  return (
    <section className="tour" aria-label="Guided tour" data-testid="tour">
      <header>
        <div>
          <p className="eyebrow">Guided tour</p>
          <h3>Seven things to try</h3>
        </div>
        <button type="button" className="icon-btn" aria-label="Hide tour" onClick={() => save({ ...state, open: false })}>
          <X aria-hidden />
        </button>
      </header>
      <div className="tour-progress" aria-hidden="true">
        <span style={{ width: `${(state.done.length / STEPS.length) * 100}%` }} />
      </div>
      <ol>
        {STEPS.map((step, i) => {
          const done = state.done.includes(i);
          return (
            <li key={step.title} className={done ? 'is-done' : undefined}>
              <span className="step-num" aria-hidden="true">
                {done ? <Check size={14} strokeWidth={3} /> : i + 1}
              </span>
              <div>
                <strong>{step.title}</strong>
                <p>{step.body}</p>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => {
                    step.run();
                    if (!done) save({ ...state, done: [...state.done, i] });
                  }}
                >
                  {step.action} <ArrowRight size={14} aria-hidden />
                </button>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
