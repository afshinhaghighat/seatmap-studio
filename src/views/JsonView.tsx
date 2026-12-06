import { useMemo, useRef, useState } from 'react';
import { seatCount } from '../core/commands';
import { serializeVenue, toStudioFile, type Issue } from '../core/schema';
import { useStudio } from '../store/studio';
import duplicateIds from '../../examples/broken-duplicate-ids.json?raw';
import unknownTier from '../../examples/broken-unknown-tier.json?raw';
import studioTheatre from '../../examples/studio-theatre.studio.json?raw';
import lanternHall from '../../examples/lantern-hall.json?raw';
import { ArrowRight, Check } from 'lucide-react';

type Format = 'venue' | 'studio';

const SAMPLES = [
  { id: 'lantern', label: 'The Lantern Hall', note: 'Seeded demo venue', text: lanternHall, ok: true },
  { id: 'studio', label: 'Studio Theatre', note: 'Studio save file', text: studioTheatre, ok: true },
  { id: 'dup', label: 'Duplicate seat IDs', note: 'Rejected', text: duplicateIds, ok: false },
  { id: 'tier', label: 'Unknown price tier', note: 'Rejected', text: unknownTier, ok: false },
  { id: 'syntax', label: 'Truncated file', note: 'Rejected', text: lanternHall.slice(0, 420), ok: false },
];

type Result = { kind: 'ok'; message: string } | { kind: 'error'; issues: Issue[] } | null;

export function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function JsonView() {
  const venue = useStudio((s) => s.venue);
  const importJson = useStudio((s) => s.importJson);
  const setView = useStudio((s) => s.setView);
  const [format, setFormat] = useState<Format>('venue');
  const [draft, setDraft] = useState('');
  const [result, setResult] = useState<Result>(null);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const text = useMemo(
    () => (format === 'venue' ? serializeVenue(venue) : `${JSON.stringify(toStudioFile(venue), null, 2)}\n`),
    [venue, format],
  );
  const filename = `${venue.id}${format === 'studio' ? '.studio' : ''}.json`;

  const runImport = (source: string) => {
    const r = importJson(source);
    if (r.ok) {
      setResult({ kind: 'ok', message: `Imported ${r.seats} seats from a ${r.source === 'studio-file' ? 'studio save file' : 'React Seatmap Kit venue'}. You can undo the import.` });
    } else {
      setResult({ kind: 'error', issues: r.issues });
    }
  };

  return (
    <div className="json-view">
      <section className="panel export-panel" aria-labelledby="export-h">
        <header className="panel-head">
          <div>
            <p className="eyebrow">Export</p>
            <h2 id="export-h">What React Seatmap Kit receives</h2>
          </div>
          <div className="segmented" role="radiogroup" aria-label="Export format">
            <button type="button" role="radio" aria-checked={format === 'venue'} onClick={() => setFormat('venue')}>
              Venue JSON
            </button>
            <button type="button" role="radio" aria-checked={format === 'studio'} onClick={() => setFormat('studio')}>
              Studio file
            </button>
          </div>
        </header>
        <p className="muted">
          {format === 'venue'
            ? 'A plain schemaVersion 1 venue. Pass it straight to <SeatPicker venue={…} />.'
            : 'The same venue in a versioned envelope, so future studio releases can migrate older saves.'}
        </p>
        <div className="stat-row">
          <span><b>{seatCount(venue)}</b> seats</span>
          <span><b>{venue.sections.length}</b> sections</span>
          <span><b>{venue.priceTiers.length}</b> tiers</span>
          <span><b>{(new Blob([text]).size / 1024).toFixed(1)}</b> KB</span>
        </div>
        <pre className="code" data-testid="export-json" tabIndex={0}>
          <code>{text}</code>
        </pre>
        <div className="btn-row">
          <button
            type="button"
            className="btn primary"
            data-testid="download-json"
            onClick={() => downloadText(filename, text)}
          >
            Download {filename}
          </button>
          <button
            type="button"
            className="btn"
            onClick={async () => {
              await navigator.clipboard?.writeText(text);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? (
              <>
                Copied <Check size={15} strokeWidth={2.5} aria-hidden />
              </>
            ) : (
              'Copy'
            )}
          </button>
          <button type="button" className="btn" onClick={() => setView('preview')}>
            Open buyer preview <ArrowRight size={15} aria-hidden />
          </button>
        </div>
      </section>

      <section className="panel import-panel" aria-labelledby="import-h">
        <header className="panel-head">
          <div>
            <p className="eyebrow">Import</p>
            <h2 id="import-h">Bring a venue back in</h2>
          </div>
        </header>
        <p className="muted">
          Paste or drop a venue or studio file. It's validated in full first: if anything is wrong, nothing changes and every problem is listed with its path.
        </p>
        <div
          className="dropzone"
          onDragOver={(e) => e.preventDefault()}
          onDrop={async (e) => {
            e.preventDefault();
            const file = e.dataTransfer.files[0];
            if (file) {
              const t = await file.text();
              setDraft(t);
              runImport(t);
            }
          }}
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder='{ "schemaVersion": 1, "id": "…", "sections": [ … ] }'
            spellCheck={false}
            aria-label="Venue JSON to import"
            data-testid="import-text"
          />
          <div className="btn-row">
            <button type="button" className="btn primary" disabled={!draft.trim()} onClick={() => runImport(draft)} data-testid="import-button">
              Validate &amp; import
            </button>
            <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
              Choose file…
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              data-testid="import-file"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const t = await file.text();
                setDraft(t);
                runImport(t);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {result?.kind === 'ok' && (
          <div className="notice success" role="status" data-testid="import-ok">
            {result.message}
          </div>
        )}
        {result?.kind === 'error' && (
          <div className="notice error" role="alert" data-testid="import-error">
            <strong>Import rejected. Your current layout is unchanged.</strong>
            <ul>
              {result.issues.slice(0, 12).map((i, n) => (
                <li key={n}>
                  <code>{i.path || '(root)'}</code> {i.message}
                </li>
              ))}
              {result.issues.length > 12 && <li>…and {result.issues.length - 12} more.</li>}
            </ul>
          </div>
        )}

        <div className="samples">
          <p className="eyebrow">Try a sample</p>
          <div className="sample-grid">
            {SAMPLES.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`sample ${s.ok ? 'is-ok' : 'is-bad'}`}
                data-testid={`sample-${s.id}`}
                onClick={() => {
                  setDraft(s.text);
                  runImport(s.text);
                }}
              >
                <span className="sample-dot" aria-hidden="true" />
                <span>
                  {s.label}
                  <small>{s.note}</small>
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
