import type { ReactNode } from 'react';
import { useStudio, type Tool } from '../store/studio';
import type { CanvasHandle } from './Canvas';

const TOOLS: { id: Tool; label: string; key: string; icon: ReactNode }[] = [
  {
    id: 'select',
    label: 'Select and move',
    key: 'V',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 3l14 8-6 1.6L10 19z" />
      </svg>
    ),
  },
  {
    id: 'row',
    label: 'Draw row',
    key: 'R',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 9c5 4 13 4 18 0" fill="none" />
        <circle cx="4" cy="10" r="1.8" />
        <circle cx="8.5" cy="12.4" r="1.8" />
        <circle cx="13" cy="13" r="1.8" />
        <circle cx="17.5" cy="11.7" r="1.8" />
        <path d="M12 3v4M10 5h4" fill="none" />
      </svg>
    ),
  },
  {
    id: 'pan',
    label: 'Pan (or hold Space)',
    key: 'H',
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 2v20M2 12h20M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3" fill="none" />
      </svg>
    ),
  },
];

export function ToolRail({ canvas }: { canvas: CanvasHandle | null }) {
  const tool = useStudio((s) => s.tool);
  const setTool = useStudio((s) => s.setTool);
  return (
    <nav className="tool-rail" aria-label="Tools">
      <div role="toolbar" aria-orientation="vertical" aria-label="Editing tools">
        {TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={tool === t.id ? 'tool is-active' : 'tool'}
            aria-pressed={tool === t.id}
            aria-label={`${t.label} (${t.key})`}
            data-tip={`${t.label} · ${t.key}`}
            data-testid={`tool-${t.id}`}
            onClick={() => setTool(t.id)}
          >
            {t.icon}
          </button>
        ))}
      </div>
      <div className="rail-sep" />
      <button type="button" className="tool" aria-label="Zoom in" data-tip="Zoom in · +" onClick={() => canvas?.zoomBy(1.25)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="6" fill="none" />
          <path d="M11 8v6M8 11h6M16 16l4 4" fill="none" />
        </svg>
      </button>
      <button type="button" className="tool" aria-label="Zoom out" data-tip="Zoom out · −" onClick={() => canvas?.zoomBy(0.8)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="6" fill="none" />
          <path d="M8 11h6M16 16l4 4" fill="none" />
        </svg>
      </button>
      <button type="button" className="tool" aria-label="Fit venue" data-tip="Fit to sheet · 0" onClick={() => canvas?.fit()}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" />
        </svg>
      </button>
    </nav>
  );
}
