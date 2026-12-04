import { useMemo, useState } from 'react';
import { SeatPicker, type AvailabilityBySeatId, type Venue } from 'react-seatmap-kit';
import 'react-seatmap-kit/styles.css';
import { findSeat, seatCount } from '../core/commands';
import { serializeVenue } from '../core/schema';
import { useStudio } from '../store/studio';
import { formatMoney } from '../editor/tierColor';

/** Small deterministic PRNG so "sold" seats are stable between renders. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sell roughly `percent` of seats in small bookings of 1–4, never wheelchair spaces. */
export function simulateAvailability(venue: Venue, percent: number, seed = 11): AvailabilityBySeatId {
  const rand = mulberry32(seed);
  const p = percent / 100 / 2.5;
  const out: Record<string, 'available' | 'unavailable'> = {};
  for (const section of venue.sections) {
    for (const row of section.rows) {
      let run = 0;
      for (const seat of row.seats) {
        const protectedSeat = seat.features?.includes('wheelchair');
        if (run > 0 && !protectedSeat) {
          out[seat.id] = 'unavailable';
          run--;
        } else if (!protectedSeat && rand() < p) {
          run = Math.floor(rand() * 4);
          out[seat.id] = 'unavailable';
        } else {
          out[seat.id] = 'available';
        }
      }
    }
  }
  return out;
}

export function PreviewView() {
  const venue = useStudio((s) => s.venue);
  const selected = useStudio((s) => s.previewSelection);
  const setSelected = useStudio((s) => s.setPreviewSelection);
  const setView = useStudio((s) => s.setView);
  const select = useStudio((s) => s.select);
  const [sold, setSold] = useState(20);
  const [max, setMax] = useState(6);
  const [lookup, setLookup] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [log, setLog] = useState<string[]>([]);

  const availability = useMemo(() => simulateAvailability(venue, sold), [venue, sold]);
  const available = Object.values(availability).filter((a) => a === 'available').length;
  const json = useMemo(() => serializeVenue(venue), [venue]);

  const findById = () => {
    const id = lookup.trim();
    const found = findSeat(venue, id);
    if (!found) {
      setLookupError(`No seat with ID "${id}" in ${venue.name}.`);
      return;
    }
    setLookupError('');
    if (availability[id] !== 'available') {
      setLookupError(`${found.section.name} ${found.row.label}${found.seat.label} is sold in this simulation. Lower "Sold" to free it.`);
      return;
    }
    if (!selected.includes(id)) setSelected([...selected, id].slice(-max));
    setLog((l) => [`api · select ${id}`, ...l].slice(0, 6));
  };

  return (
    <div className="preview-view">
      <header className="preview-head">
        <div>
          <p className="eyebrow">Buyer preview · React Seatmap Kit</p>
          <h2>{venue.name}</h2>
          <p className="muted">
            This is the exported JSON rendered by the real <code>&lt;SeatPicker /&gt;</code>, exactly as a customer would see it at checkout.
          </p>
        </div>
        <div className="preview-controls">
          <label className="field compact">
            <span className="label">
              Sold <output>{sold}%</output>
            </span>
            <input type="range" min={0} max={60} value={sold} onChange={(e) => setSold(Number(e.target.value))} data-testid="sold-slider" />
          </label>
          <label className="field compact">
            <span className="label">Max seats</span>
            <select value={max} onChange={(e) => setMax(Number(e.target.value))}>
              {[2, 4, 6, 8, 10].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <form
            className="lookup"
            onSubmit={(e) => {
              e.preventDefault();
              findById();
            }}
          >
            <label className="field compact">
              <span className="label">Select by seat ID</span>
              <input value={lookup} onChange={(e) => setLookup(e.target.value)} placeholder="stalls-e-9" className="mono" data-testid="lookup-input" />
            </label>
            <button type="submit" className="btn" data-testid="lookup-button">
              Select
            </button>
          </form>
        </div>
      </header>
      {lookupError && (
        <p className="notice error slim" role="alert">
          {lookupError}
        </p>
      )}

      <div className="preview-body">
        <div className="picker-frame" data-testid="buyer-preview">
          <SeatPicker
            venue={venue}
            availabilityBySeatId={availability}
            selectedSeatIds={selected}
            maxSelection={max}
            locale="en-GB"
            onSelectionChange={(ids, meta) => {
              setSelected(ids);
              setLog((l) => [`${meta.source} · ${meta.action}${meta.seatId ? ` ${meta.seatId}` : ''}`, ...l].slice(0, 6));
            }}
            onSelectionRejected={(r) => setLog((l) => [`rejected · ${r.reason} ${r.seatId}`, ...l].slice(0, 6))}
            summaryFooter={
              <button type="button" className="btn primary block" disabled={selected.length === 0}>
                Continue to payment
              </button>
            }
          />
        </div>
        <aside className="preview-side">
          <div className="card">
            <header>
              <h3>Live props</h3>
            </header>
            <div className="card-body">
              <dl className="kv">
                <dt>Seats</dt>
                <dd>{seatCount(venue)}</dd>
                <dt>Available</dt>
                <dd>{available}</dd>
                <dt>selectedSeatIds</dt>
                <dd>
                  <code data-testid="preview-selected">{selected.length ? selected.join(', ') : '[]'}</code>
                </dd>
                <dt>Total</dt>
                <dd>
                  {formatMoney(
                    selected.reduce((sum, id) => {
                      const seat = findSeat(venue, id)?.seat;
                      return sum + (venue.priceTiers.find((t) => t.id === seat?.priceTierId)?.priceMinor ?? 0);
                    }, 0),
                    venue.currency,
                  )}
                </dd>
              </dl>
              {selected.length > 0 && (
                <button
                  type="button"
                  className="btn block"
                  onClick={() => {
                    select(selected);
                    setView('editor');
                  }}
                >
                  Show these seats in the editor
                </button>
              )}
            </div>
          </div>
          <div className="card">
            <header>
              <h3>Events</h3>
            </header>
            <div className="card-body">
              <ol className="event-log" aria-live="polite">
                {log.length === 0 ? <li className="muted">Pick a seat to see onSelectionChange fire.</li> : log.map((l, i) => <li key={i}>{l}</li>)}
              </ol>
            </div>
          </div>
          <div className="card">
            <header>
              <h3>Embed it</h3>
            </header>
            <div className="card-body">
              <pre className="code small">
                <code>{`import { SeatPicker } from 'react-seatmap-kit';
import 'react-seatmap-kit/styles.css';
import venue from './${venue.id}.json';

<SeatPicker
  venue={venue}
  availabilityBySeatId={availability}
  selectedSeatIds={ids}
  onSelectionChange={setIds}
  maxSelection={${max}}
/>`}</code>
              </pre>
              <p className="muted small">{(json.length / 1024).toFixed(1)} KB of venue JSON · schemaVersion 1</p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
