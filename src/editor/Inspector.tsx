import { useMemo } from 'react';
import type { Venue } from 'react-seatmap-kit/core';
import {
  addSection,
  addTier,
  deleteSeats,
  deleteSection,
  deleteTier,
  duplicateRow,
  findRow,
  findSeat,
  fullySelectedRows,
  measureRowCurve,
  measureSpacing,
  moveRowToSection,
  relabelRow,
  renameSection,
  renumberRow,
  reshapeRow,
  setSeatFeature,
  setSeatTier,
  updateSeat,
  updateTier,
  updateVenue,
} from '../core/commands';
import { SEAT_FEATURES } from '../core/schema';
import { useStudio } from '../store/studio';
import { Card, NumberField, SelectField, SliderField, TextField, Toggle } from '../ui/fields';
import { HistoryPanel } from './HistoryPanel';
import { formatMoney, minorFactor, TIER_PALETTE, tierColor } from './tierColor';
import {
  Accessibility,
  ArrowLeft,
  ArrowRight,
  EyeOff,
  Footprints,
  SeparatorVertical,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-react';

export const FEATURE_INFO: Record<(typeof SEAT_FEATURES)[number], { label: string; hint: string; icon: LucideIcon }> = {
  wheelchair: { label: 'Wheelchair space', hint: 'Drawn as a square in the editor and the buyer map', icon: Accessibility },
  companion: { label: 'Companion seat', hint: 'Next to a wheelchair space', icon: UsersRound },
  'step-free': { label: 'Step-free route', hint: 'Reachable without stairs', icon: Footprints },
  aisle: { label: 'Aisle seat', hint: 'At the end of a row', icon: SeparatorVertical },
  'restricted-view': { label: 'Restricted view', hint: 'Pillar, overhang or sightline issue', icon: EyeOff },
};

export function Inspector() {
  const tool = useStudio((s) => s.tool);
  const selection = useStudio((s) => s.selection);
  const venue = useStudio((s) => s.venue);

  return (
    <aside className="inspector" aria-label="Inspector">
      <div className="inspector-scroll">
        {tool === 'row' ? (
          <RowToolPanel />
        ) : selection.length === 1 ? (
          <SeatPanel seatId={selection[0]!} />
        ) : selection.length > 1 ? (
          <MultiPanel ids={selection} />
        ) : (
          <VenuePanels venue={venue} />
        )}
        <HistoryPanel />
      </div>
    </aside>
  );
}

function tierOptions(venue: Venue) {
  return venue.priceTiers.map((t) => ({ value: t.id, label: `${t.name} · ${formatMoney(t.priceMinor, venue.currency)}` }));
}

// ─── Row tool ────────────────────────────────────────────────────────────────

function RowToolPanel() {
  const venue = useStudio((s) => s.venue);
  const d = useStudio((s) => s.rowDefaults);
  const set = useStudio((s) => s.setRowDefaults);
  return (
    <Card title="Draw a row" testId="row-tool-panel">
      <p className="hint">
        Drag across the sheet to lay a row. Seats are spaced along the arc and numbered from house left. Hold <kbd>Shift</kbd> to keep it level.
      </p>
      <SelectField label="Section" value={d.sectionId} options={venue.sections.map((s) => ({ value: s.id, label: s.name }))} onChange={(v) => set({ sectionId: v })} testId="row-section" />
      <SelectField label="Price tier" value={d.priceTierId} options={tierOptions(venue)} onChange={(v) => set({ priceTierId: v })} testId="row-tier" />
      <SliderField label="Seat spacing" value={d.spacing} min={16} max={48} onChange={(v) => set({ spacing: v })} format={(v) => `${v} u`} testId="row-spacing" />
      <SliderField label="Curve" value={d.curve} min={-80} max={80} onChange={(v) => set({ curve: v })} format={(v) => (v === 0 ? 'straight' : `${v > 0 ? '+' : ''}${v} u`)} testId="row-curve" />
      <SelectField
        label="Snap to grid"
        value={String(d.grid)}
        options={[
          { value: '0', label: 'Off' },
          { value: '5', label: '5 units' },
          { value: '10', label: '10 units' },
          { value: '25', label: '25 units' },
        ]}
        onChange={(v) => set({ grid: Number(v) })}
      />
      <Toggle label="Number right to left" checked={d.reverseNumbering} onChange={(v) => set({ reverseNumbering: v })} />
    </Card>
  );
}

// ─── One seat ────────────────────────────────────────────────────────────────

function SeatPanel({ seatId }: { seatId: string }) {
  const venue = useStudio((s) => s.venue);
  const run = useStudio((s) => s.run);
  const select = useStudio((s) => s.select);
  const found = findSeat(venue, seatId);
  if (!found) return null;
  const { seat, row, section } = found;
  return (
    <Card
      title={
        <>
          Seat {row.label}
          {seat.label} <small>{section.name}</small>
        </>
      }
      testId="seat-panel"
    >
      <div className="id-chip" title="Seat IDs never change once created; tickets refer to them.">
        <span>ID</span>
        <code data-testid="seat-id">{seat.id}</code>
        <button type="button" className="ghost-btn" onClick={() => navigator.clipboard?.writeText(seat.id)} aria-label="Copy seat ID">
          Copy
        </button>
      </div>
      <div className="grid-2">
        <TextField label="Seat label" value={seat.label} onCommit={(v) => run(`Relabel seat ${row.label}${seat.label} → ${v}`, (x) => updateSeat(x, seat.id, { label: v }))} testId="seat-label" />
        <TextField label="Row label" value={row.label} onCommit={(v) => run(`Rename row ${row.label} → ${v}`, (x) => relabelRow(x, row.id, v))} />
      </div>
      <TierPicker value={seat.priceTierId} onChange={(t) => run(`Set seat ${row.label}${seat.label} to ${venue.priceTiers.find((p) => p.id === t)?.name}`, (x) => setSeatTier(x, [seat.id], t))} />
      <div className="grid-2">
        <NumberField label="X" value={seat.x} step={1} onCommit={(v) => run('Move seat', (x) => updateSeat(x, seat.id, { x: v }))} testId="seat-x" />
        <NumberField label="Y" value={seat.y} step={1} onCommit={(v) => run('Move seat', (x) => updateSeat(x, seat.id, { y: v }))} testId="seat-y" />
      </div>
      <FeatureToggles ids={[seatId]} />
      <div className="btn-row">
        <button type="button" className="btn" onClick={() => select(row.seats.map((s) => s.id))}>
          Select row {row.label}
        </button>
        <button type="button" className="btn danger" onClick={() => run(`Delete seat ${row.label}${seat.label}`, (x) => deleteSeats(x, [seat.id]), [])}>
          Delete
        </button>
      </div>
    </Card>
  );
}

function TierPicker({ value, onChange, mixed }: { value: string; onChange: (id: string) => void; mixed?: boolean }) {
  const venue = useStudio((s) => s.venue);
  return (
    <div className="field">
      <span className="label">Price tier</span>
      <div className="tier-picker" role="radiogroup" aria-label="Price tier">
        {venue.priceTiers.map((t) => (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={!mixed && value === t.id}
            className="tier-chip"
            style={{ ['--tier' as string]: tierColor(venue, t.id) }}
            onClick={() => onChange(t.id)}
            data-testid={`tier-${t.id}`}
          >
            <span className="swatch" />
            {t.name}
            <small>{formatMoney(t.priceMinor, venue.currency)}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

function FeatureToggles({ ids }: { ids: string[] }) {
  const venue = useStudio((s) => s.venue);
  const run = useStudio((s) => s.run);
  const seats = ids.map((id) => findSeat(venue, id)?.seat).filter((s) => s !== undefined);
  return (
    <div className="field">
      <span className="label">Accessibility &amp; comfort</span>
      <div className="feature-list">
        {SEAT_FEATURES.map((f) => {
          const on = seats.filter((s) => s.features?.includes(f)).length;
          const info = FEATURE_INFO[f];
          return (
            <Toggle
              key={f}
              label={info.label}
              hint={info.hint}
              icon={<info.icon size={15} aria-hidden />}
              checked={on === seats.length && on > 0}
              mixed={on > 0 && on < seats.length}
              testId={`feature-${f}`}
              onChange={(v) => run(`${v ? 'Mark' : 'Unmark'} ${seats.length === 1 ? 'seat' : `${seats.length} seats`} ${info.label.toLowerCase()}`, (x) => setSeatFeature(x, ids, f, v))}
            />
          );
        })}
      </div>
    </div>
  );
}

// ─── Several seats / rows ────────────────────────────────────────────────────

function MultiPanel({ ids }: { ids: string[] }) {
  const venue = useStudio((s) => s.venue);
  const run = useStudio((s) => s.run);
  const idSet = useMemo(() => new Set(ids), [ids]);
  const rows = fullySelectedRows(venue, idSet);
  const tiers = new Set(ids.map((id) => findSeat(venue, id)?.seat.priceTierId));
  const singleRow = rows.length === 1 && findRow(venue, rows[0]!)!.row.seats.length === ids.length ? rows[0]! : null;

  return (
    <>
      {singleRow && <RowPanel rowId={singleRow} />}
      <Card title={`${ids.length} seats selected`} testId="multi-panel">
        {rows.length > 1 && <p className="hint">Whole rows: {rows.map((r) => findRow(venue, r)!.row.label).join(', ')}</p>}
        <TierPicker
          value={[...tiers][0] ?? ''}
          mixed={tiers.size > 1}
          onChange={(t) => run(`Set ${ids.length} seats to ${venue.priceTiers.find((p) => p.id === t)?.name}`, (x) => setSeatTier(x, ids, t))}
        />
        <FeatureToggles ids={ids} />
        <div className="btn-row">
          <button type="button" className="btn danger" onClick={() => run(`Delete ${ids.length} seats`, (x) => deleteSeats(x, ids), [])}>
            Delete {ids.length} seats
          </button>
        </div>
        <p className="hint">Arrow keys nudge the selection by 1 unit, Shift + arrows by 10. Drag any selected seat to move them together.</p>
      </Card>
    </>
  );
}

function RowPanel({ rowId }: { rowId: string }) {
  const venue = useStudio((s) => s.venue);
  const run = useStudio((s) => s.run);
  const found = findRow(venue, rowId);
  if (!found) return null;
  const { row, section } = found;
  const spacing = measureSpacing(row);
  const curve = measureRowCurve(row);
  const labels = row.seats.map((s) => Number(s.label));
  const reversed = labels.length > 1 && labels.every((n) => Number.isFinite(n)) && labels[0]! > labels[labels.length - 1]!;

  return (
    <Card title={<>Row {row.label} <small>{section.name} · {row.seats.length} seats</small></>} testId="row-panel">
      <div className="grid-2">
        <TextField label="Row label" value={row.label} onCommit={(v) => run(`Rename row ${row.label} → ${v}`, (x) => relabelRow(x, row.id, v))} testId="row-label" />
        <SelectField
          label="Section"
          value={section.id}
          options={venue.sections.map((s) => ({ value: s.id, label: s.name }))}
          onChange={(v) => run(`Move row ${row.label} to ${venue.sections.find((s) => s.id === v)?.name}`, (x) => moveRowToSection(x, row.id, v))}
        />
      </div>
      <SliderField
        label="Spacing"
        value={Math.round(spacing)}
        min={14}
        max={56}
        format={(v) => `${v} u`}
        testId="row-panel-spacing"
        onChange={(v) => run(`Respace row ${row.label}`, (x) => reshapeRow(x, row.id, { spacing: v }), undefined, { coalesce: true })}
      />
      <SliderField
        label="Curve"
        value={Math.round(curve)}
        min={-120}
        max={120}
        format={(v) => (v === 0 ? 'straight' : `${v > 0 ? '+' : ''}${v} u`)}
        testId="row-panel-curve"
        onChange={(v) => run(`Bend row ${row.label}`, (x) => reshapeRow(x, row.id, { curve: v }), undefined, { coalesce: true })}
      />
      <div className="btn-row wrap">
        <button type="button" className="btn" onClick={() => run(`Renumber row ${row.label} ${reversed ? 'left to right' : 'right to left'}`, (x) => renumberRow(x, row.id, { reverse: !reversed }))}>
          Renumber {reversed ? <ArrowRight size={16} aria-hidden /> : <ArrowLeft size={16} aria-hidden />}
        </button>
        <button type="button" className="btn" onClick={() => run(`Renumber row ${row.label} odd/even`, (x) => renumberRow(x, row.id, { start: 1, step: 2 }))}>
          Odd numbers
        </button>
        <button
          type="button"
          className="btn"
          data-testid="duplicate-row"
          onClick={() => {
            const res = duplicateRow(venue, row.id, 0, spacing * 1.2 || 30);
            const label = findRow(res.venue, res.rowId)?.row.label;
            run(`Duplicate row ${row.label} as ${label}`, () => res.venue, res.seatIds);
          }}
        >
          Duplicate below
        </button>
      </div>
    </Card>
  );
}

// ─── Nothing selected ────────────────────────────────────────────────────────

function VenuePanels({ venue }: { venue: Venue }) {
  const run = useStudio((s) => s.run);
  const counts = useMemo(() => {
    const byTier = new Map<string, number>();
    const bySection = new Map<string, number>();
    for (const s of venue.sections) {
      let n = 0;
      for (const r of s.rows) {
        n += r.seats.length;
        for (const seat of r.seats) byTier.set(seat.priceTierId, (byTier.get(seat.priceTierId) ?? 0) + 1);
      }
      bySection.set(s.id, n);
    }
    return { byTier, bySection };
  }, [venue]);
  const factor = minorFactor(venue.currency);

  return (
    <>
      <Card title="Venue" testId="venue-panel">
        <TextField label="Name" value={venue.name} onCommit={(v) => run(`Rename venue to ${v}`, (x) => updateVenue(x, { name: v }))} testId="venue-name" />
        <div className="grid-2">
          <TextField label="Currency" value={venue.currency} mono onCommit={(v) => run(`Set currency to ${v.toUpperCase()}`, (x) => updateVenue(x, { currency: v.toUpperCase() }))} />
          <NumberField label="Seat radius" value={venue.seatRadius ?? 10} min={4} max={30} onCommit={(v) => run('Change seat radius', (x) => updateVenue(x, { seatRadius: v }))} />
        </div>
        <div className="grid-2">
          <NumberField label="Sheet width" value={venue.viewBox.width} min={200} max={5000} step={10} onCommit={(v) => run('Resize sheet', (x) => updateVenue(x, { viewBox: { ...x.viewBox, width: v } }))} />
          <NumberField label="Sheet height" value={venue.viewBox.height} min={200} max={5000} step={10} onCommit={(v) => run('Resize sheet', (x) => updateVenue(x, { viewBox: { ...x.viewBox, height: v } }))} />
        </div>
        <Toggle
          label="Show stage"
          checked={!!venue.stage}
          onChange={(on) =>
            run(on ? 'Add stage' : 'Remove stage', (x) =>
              updateVenue(x, { stage: on ? { x: x.viewBox.width / 2 - 170, y: 34, width: 340, height: 64, label: 'Stage' } : undefined }),
            )
          }
        />
        {venue.stage && (
          <TextField label="Stage label" value={venue.stage.label ?? 'Stage'} onCommit={(v) => run('Rename stage', (x) => updateVenue(x, { stage: { ...x.stage!, label: v } }))} />
        )}
      </Card>

      <Card
        title="Price tiers"
        testId="tiers-panel"
        action={
          <button
            type="button"
            className="ghost-btn"
            onClick={() =>
              run('Add price tier', (x) => addTier(x, { name: `Tier ${x.priceTiers.length + 1}`, priceMinor: 3000, color: TIER_PALETTE[x.priceTiers.length % TIER_PALETTE.length] }).venue)
            }
          >
            + Add
          </button>
        }
      >
        <ul className="tier-list">
          {venue.priceTiers.map((t) => (
            <li key={t.id} style={{ ['--tier' as string]: tierColor(venue, t.id) }}>
              <label className="swatch-input" title="Tier colour">
                <input type="color" value={tierColor(venue, t.id)} onChange={(e) => run(`Recolour ${t.name}`, (x) => updateTier(x, t.id, { color: e.target.value }), undefined, { coalesce: true })} />
              </label>
              <TextField label="Name" value={t.name} onCommit={(v) => run(`Rename tier ${t.name} → ${v}`, (x) => updateTier(x, t.id, { name: v }))} />
              <NumberField
                label="Price"
                value={t.priceMinor / factor}
                step={factor === 1 ? 1 : 0.5}
                min={0}
                suffix={venue.currency}
                onCommit={(v) => run(`Reprice ${t.name}`, (x) => updateTier(x, t.id, { priceMinor: Math.round(v * factor) }))}
              />
              <span className="count" title="Seats in this tier">
                {counts.byTier.get(t.id) ?? 0}
              </span>
              {venue.priceTiers.length > 1 && (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Delete ${t.name}`}
                  title={`Delete ${t.name}; its seats move to ${venue.priceTiers.find((p) => p.id !== t.id)!.name}`}
                  onClick={() => run(`Delete tier ${t.name}`, (x) => deleteTier(x, t.id, x.priceTiers.find((p) => p.id !== t.id)!.id))}
                >
                  <X aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <Card
        title="Sections"
        testId="sections-panel"
        action={
          <button type="button" className="ghost-btn" onClick={() => run('Add section', (x) => addSection(x, `Section ${x.sections.length + 1}`).venue)}>
            + Add
          </button>
        }
      >
        <ul className="section-list">
          {venue.sections.map((s) => (
            <li key={s.id}>
              <TextField label={`${s.rows.length} rows · ${counts.bySection.get(s.id) ?? 0} seats`} value={s.name} onCommit={(v) => run(`Rename section ${s.name} → ${v}`, (x) => renameSection(x, s.id, v))} />
              {venue.sections.length > 1 && (
                <button type="button" className="icon-btn" aria-label={`Delete ${s.name}`} title={`Delete ${s.name} and its rows`} onClick={() => run(`Delete section ${s.name}`, (x) => deleteSection(x, s.id))}>
                  <X aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
