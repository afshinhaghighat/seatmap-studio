import { Maximize, MousePointer2, Move, Spline, ZoomIn, ZoomOut, type LucideIcon } from 'lucide-react';
import { useStudio, type Tool } from '../store/studio';
import type { CanvasHandle } from './Canvas';

const TOOLS: { id: Tool; label: string; key: string; icon: LucideIcon }[] = [
  { id: 'select', label: 'Select and move', key: 'V', icon: MousePointer2 },
  { id: 'row', label: 'Draw row', key: 'R', icon: Spline },
  { id: 'pan', label: 'Pan (or hold Space)', key: 'H', icon: Move },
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
            <t.icon aria-hidden />
          </button>
        ))}
      </div>
      <div className="rail-sep" />
      <button type="button" className="tool" aria-label="Zoom in" data-tip="Zoom in · +" onClick={() => canvas?.zoomBy(1.25)}>
        <ZoomIn aria-hidden />
      </button>
      <button type="button" className="tool" aria-label="Zoom out" data-tip="Zoom out · −" onClick={() => canvas?.zoomBy(0.8)}>
        <ZoomOut aria-hidden />
      </button>
      <button type="button" className="tool" aria-label="Fit venue" data-tip="Fit to sheet · 0" onClick={() => canvas?.fit()}>
        <Maximize aria-hidden />
      </button>
    </nav>
  );
}
