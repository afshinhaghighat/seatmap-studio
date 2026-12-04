import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { allSeats, seatCount } from './core/commands';
import { serializeVenue } from './core/schema';
import { Canvas, type CanvasHandle } from './editor/Canvas';
import { Inspector } from './editor/Inspector';
import { ToolRail } from './editor/ToolRail';
import { SHORTCUTS, useShortcuts } from './editor/useShortcuts';
import { Tour } from './editor/Tour';
import { useStudio, type View } from './store/studio';
import { downloadText, JsonView } from './views/JsonView';
import { Logo } from './ui/Logo';
import { useTheme } from './ui/useTheme';

// The buyer preview pulls in React Seatmap Kit and d3-zoom; load it on first use.
const PreviewView = lazy(() => import('./views/PreviewView').then((m) => ({ default: m.PreviewView })));

const VIEWS: { id: View; label: string; hint: string }[] = [
  { id: 'editor', label: 'Editor', hint: 'Draw and adjust' },
  { id: 'preview', label: 'Buyer preview', hint: 'React Seatmap Kit' },
  { id: 'json', label: 'Import / export', hint: 'Venue JSON' },
];

export function App() {
  const view = useStudio((s) => s.view);
  const setView = useStudio((s) => s.setView);
  const venue = useStudio((s) => s.venue);
  const canUndo = useStudio((s) => s.history.past.length > 0);
  const canRedo = useStudio((s) => s.history.future.length > 0);
  const undoLabel = useStudio((s) => s.history.past[s.history.past.length - 1]?.label);
  const redoLabel = useStudio((s) => s.history.future[0]?.label);
  const undo = useStudio((s) => s.undo);
  const redo = useStudio((s) => s.redo);
  const resetToSeed = useStudio((s) => s.resetToSeed);
  const [canvas, setCanvas] = useState<CanvasHandle | null>(null);
  const [showKeys, setShowKeys] = useState(false);
  const { theme, toggle } = useTheme();
  const outside = useMemo(
    () => allSeats(venue).filter((s) => s.x < 0 || s.y < 0 || s.x > venue.viewBox.width || s.y > venue.viewBox.height).length,
    [venue],
  );
  const onReady = useCallback((api: CanvasHandle) => setCanvas(api), []);

  useShortcuts(canvas, view === 'editor');

  // Global undo/redo also works outside the editor.
  useEffect(() => {
    if (view === 'editor') return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, undo, redo]);

  return (
    <div className="app" data-view={view}>
      <header className="topbar">
        <a className="brand" href="./" aria-label="Seatmap Studio home">
          <Logo />
          <span>
            Seatmap <em>Studio</em>
          </span>
        </a>

        <nav className="view-tabs" aria-label="Views">
          {VIEWS.map((v) => (
            <button key={v.id} type="button" aria-current={view === v.id ? 'page' : undefined} onClick={() => setView(v.id)} data-testid={`view-${v.id}`}>
              {v.label}
              <small>{v.hint}</small>
            </button>
          ))}
        </nav>

        <div className="top-actions">
          <div className="btn-group">
            <button type="button" className="icon-btn lg" onClick={undo} disabled={!canUndo} aria-label={undoLabel ? `Undo ${undoLabel}` : 'Undo'} title={undoLabel ? `Undo: ${undoLabel} (⌘Z)` : 'Nothing to undo'} data-testid="undo">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 7L4 12l5 5M4 12h11a5 5 0 010 10h-2" fill="none" />
              </svg>
            </button>
            <button type="button" className="icon-btn lg" onClick={redo} disabled={!canRedo} aria-label={redoLabel ? `Redo ${redoLabel}` : 'Redo'} title={redoLabel ? `Redo: ${redoLabel} (⇧⌘Z)` : 'Nothing to redo'} data-testid="redo">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M15 7l5 5-5 5M20 12H9a5 5 0 000 10h2" fill="none" />
              </svg>
            </button>
          </div>
          <button type="button" className="btn" onClick={() => setView('json')}>
            Import
          </button>
          <button type="button" className="btn primary" onClick={() => downloadText(`${venue.id}.json`, serializeVenue(venue))} data-testid="quick-export">
            Export<span className="hide-sm"> JSON</span>
          </button>
          <button type="button" className="icon-btn lg" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} title="Toggle theme">
            {theme === 'dark' ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" fill="none" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z" />
              </svg>
            )}
          </button>
        </div>
      </header>

      <main className="workspace">
        {view === 'editor' && (
          <div className="editor">
            <ToolRail canvas={canvas} />
            <div className="stage-area">
              <Canvas onReady={onReady} />
              <Tour />
            </div>
            <Inspector />
          </div>
        )}
        {view === 'preview' && (
          <Suspense fallback={<div className="loading">Loading React Seatmap Kit…</div>}>
            <PreviewView />
          </Suspense>
        )}
        {view === 'json' && <JsonView />}
      </main>

      <footer className="statusbar">
        <span className="status-venue" data-testid="status-venue">
          <span className={outside ? 'dot warn' : 'dot ok'} aria-hidden="true" />
          {venue.name} · {seatCount(venue)} seats · valid schemaVersion 1
          {outside > 0 && <b className="warn-text"> · {outside} outside the sheet (buyers won't see them)</b>}
        </span>
        <span className="muted">Saved in this browser</span>
        <button type="button" className="link-btn" onClick={() => setShowKeys((v) => !v)} aria-expanded={showKeys}>
          Shortcuts
        </button>
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            if (window.confirm('Replace the current venue with The Lantern Hall? You can undo this.')) resetToSeed();
          }}
        >
          Reset demo
        </button>
        <span className="spacer" />
        <a href="https://github.com/afshinhaghighat/seatmap-studio" target="_blank" rel="noreferrer">
          GitHub
        </a>
        <a href="https://github.com/afshinhaghighat/seatmap-studio/blob/main/docs/case-study.md" target="_blank" rel="noreferrer">
          Case study
        </a>
        <span className="credit">
          Made by{' '}
          <a href="https://afshin.dev" target="_blank" rel="noreferrer">
            Afshin Haghighatnia
          </a>
        </span>
      </footer>

      {showKeys && (
        <div className="keys-popover" role="dialog" aria-label="Keyboard shortcuts">
          <header>
            <h3>Keyboard shortcuts</h3>
            <button type="button" className="icon-btn" onClick={() => setShowKeys(false)} aria-label="Close">
              ×
            </button>
          </header>
          <dl>
            {SHORTCUTS.map(([k, d]) => (
              <div key={k}>
                <dt>
                  <kbd>{k}</kbd>
                </dt>
                <dd>{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
