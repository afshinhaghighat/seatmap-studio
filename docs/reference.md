# Seatmap Studio reference

- [Editor layout](#editor-layout)
- [Tools and gestures](#tools-and-gestures)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Inspector panels](#inspector-panels)
- [Export schema](#export-schema)
- [IDs and labels](#ids-and-labels)
- [Import and validation](#import-and-validation)
- [Undo behaviour](#undo-behaviour)
- [Persistence](#persistence)
- [Buyer embed walkthrough](#buyer-embed-walkthrough)
- [Code map](#code-map)

## Editor layout

| Area | Purpose |
| --- | --- |
| Top bar | Switch between **Editor**, **Buyer preview** and **Import / export**; undo, redo, quick export, theme toggle. |
| Tool rail (left) | Select, Draw row, Pan, zoom in, zoom out, fit to sheet. |
| Canvas | The venue sheet (its `viewBox`), a 10/50-unit grid, the stage and every seat. |
| Inspector (right) | Context panel for the current tool or selection, then the History list. |
| Status bar | Venue name, seat count, schema status and a warning if any seat sits outside the sheet. |

The canvas draws seats in their tier colour. Wheelchair spaces are squares, companion seats have a small dot, aisle seats a tick underneath, and restricted-view seats a dashed outline. Seat numbers appear once you zoom in far enough to read them.

## Tools and gestures

### Select (V)

| Gesture | Result |
| --- | --- |
| Click a seat | Select it. |
| Shift, ⌘ or Ctrl + click | Add or remove a seat from the selection. |
| Double-click a seat | Select its whole row (opens the Row panel). |
| Drag from empty space | Marquee select. Hold Shift to add to the current selection. |
| Drag a selected seat | Move the whole selection. The grabbed seat snaps to the grid; Shift locks the move to one axis. One undo step per drag. |

### Draw row (R)

Drag from one end of the row to the other. The ghost shows the seats that will be created and a count tag.

- Seats are spaced at **Seat spacing** along the arc. The number of seats is `round(arcLength / spacing) + 1`.
- **Curve** is the bow (sagitta) in venue units. Positive bows away from a stage at the top of the sheet, which is the usual "smile" shape. Negative bows towards it. Zero is straight.
- Endpoints snap to **Snap to grid** (off, 5, 10 or 25 units). Hold Shift to keep the row level.
- Seats are numbered 1…n from house left (smaller x), or right to left if **Number right to left** is on. Drag direction doesn't matter.
- A drag shorter than ¾ of the spacing does nothing, so stray clicks don't create seats.
- The new row gets the next free letter in its section (A…Z, AA, AB…), and the tool stays active so you can draw the next row straight away.

### Pan (H, or hold Space)

Drag to move the view. The middle mouse button pans with any tool. A trackpad two-finger scroll pans, and pinch or Ctrl/⌘ + wheel zooms around the pointer.

## Keyboard shortcuts

Shortcuts are ignored while you're typing in a field. The **Shortcuts** link in the status bar shows this list in the app.

| Keys | Action |
| --- | --- |
| <kbd>V</kbd> / <kbd>R</kbd> / <kbd>H</kbd> | Select, Draw row, Pan |
| Hold <kbd>Space</kbd> | Pan temporarily |
| Arrows | Nudge selection 1 unit (Shift: 10). A burst of presses is one undo step. |
| <kbd>⌘/Ctrl</kbd> + <kbd>Z</kbd> | Undo |
| <kbd>⌘/Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd>, or <kbd>Ctrl</kbd> + <kbd>Y</kbd> | Redo |
| <kbd>⌘/Ctrl</kbd> + <kbd>A</kbd> | Select every seat |
| <kbd>⌘/Ctrl</kbd> + <kbd>D</kbd> | Duplicate the selected row below it |
| <kbd>Delete</kbd> / <kbd>Backspace</kbd> | Delete selected seats (empty rows are removed) |
| <kbd>Esc</kbd> | Clear selection and return to Select |
| <kbd>+</kbd> / <kbd>−</kbd> / <kbd>0</kbd> | Zoom in, zoom out, fit to sheet |

## Inspector panels

| When | Panel | Controls |
| --- | --- | --- |
| Draw row tool | **Draw a row** | Section, price tier, spacing, curve, grid snap, numbering direction. |
| Nothing selected | **Venue** | Name, currency (ISO 4217), seat radius, sheet width and height, stage on/off and label. |
| | **Price tiers** | Colour, name, price (in major units; stored as integer minor units), seat count. Deleting a tier moves its seats to the first remaining tier. The last tier can't be deleted. |
| | **Sections** | Rename, add, delete (with its rows). The last section can't be deleted. |
| One seat | **Seat** | Permanent ID (with copy), seat label, row label, tier, exact X/Y, five feature toggles, select row, delete. |
| Several seats | **N seats selected** | Bulk tier, bulk feature toggles (shown half-on when mixed), delete. |
| Exactly one whole row | **Row** (above the bulk panel) | Row label, section, spacing slider, curve slider, renumber left↔right, odd numbers, duplicate below. |
| Always | **History** | Every edit by name and time. Click a step to jump to it; steps after the current one are struck through until you make a new edit. |

## Export schema

**Import / export → Venue JSON** is the exact object React Seatmap Kit expects. The studio adds no fields of its own.

```ts
interface Venue {
  schemaVersion: 1;
  id: string;
  name: string;
  currency: string;                       // ISO 4217, e.g. "GBP"
  viewBox: { width: number; height: number };
  seatRadius?: number;                    // venue units, default 10 in the kit
  stage?: { x: number; y: number; width: number; height: number; label?: string };
  priceTiers: { id: string; name: string; priceMinor: number; color?: string }[];
  sections: {
    id: string;
    name: string;
    rows: {
      id: string;
      label: string;
      seats: {
        id: string;
        label: string;
        x: number;                         // seat centre, same space as viewBox
        y: number;
        priceTierId: string;
        features?: ('wheelchair' | 'companion' | 'step-free' | 'aisle' | 'restricted-view' | string)[];
      }[];
    }[];
  }[];
}
```

Rules the studio enforces on import and guarantees on export:

- Seat, row, section and price tier IDs are unique at their level.
- Every `priceTierId` refers to an existing tier.
- `priceMinor` is a non-negative integer in the currency's minor unit (pence, cents, yen).
- Coordinates are finite numbers rounded to two decimals.
- An empty `features` array is omitted rather than written as `[]`.

**Studio file** wraps the same venue so future versions can migrate older saves:

```json
{
  "format": "seatmap-studio",
  "formatVersion": 1,
  "savedAt": "2026-12-04T12:00:00.000Z",
  "venue": { "schemaVersion": 1, "...": "..." }
}
```

Both forms can be imported. A file with an unknown `formatVersion` is rejected with a clear message rather than guessed at.

## IDs and labels

Labels are what's printed on the ticket. IDs are what your orders, holds and analytics refer to. The studio treats them differently on purpose:

- New rows get the ID `<sectionId>-<label slug>` and new seats `<rowId>-<n>`, e.g. `stalls-e-9`.
- **Renaming a row or relabelling a seat never changes its ID.** Renumbering a row only changes labels.
- If a generated ID is already taken (for example after renaming row A to B and drawing a new A), the studio appends `~2`, `~3`, … instead of reusing it.
- Duplicating a row creates brand-new IDs.
- IDs are allocated against the current venue only. If you delete a seat and later draw a new one in the same place, it can receive the same ID. When a seat may already be on orders, move or relabel it instead of deleting and redrawing.

## Import and validation

Import from the **Import / export** view by pasting into the box, choosing a file, or dropping a file onto it.

1. The text is parsed as JSON. A syntax error is reported as one issue.
2. If it has a `format` key it's treated as a studio file; otherwise as a bare venue.
3. The venue shape is checked with Zod, collecting every problem with its JSON path.
4. Cross-reference checks run: duplicate tier, section, row and seat IDs, and unknown tiers. A duplicate seat ID message also says where the first one was.
5. **Only if all checks pass** does the venue replace the current one, as a single undoable step called `Import "<name>"`.

On failure the editor, history and selection are untouched and the panel says *Import rejected. Your current layout is unchanged.* with up to 12 issues listed.

The **Try a sample** buttons load the files in [`examples/`](../examples): two valid venues, a file with duplicate seat IDs, one with an unknown price tier, and a truncated file.

## Undo behaviour

- Every change to the venue goes through `store.run(label, fn)` or a gesture's `commit(label, before)`, which records `{ label, before, after, at }`.
- **Undo restores the exact previous venue object.** For a bulk operation (bend a row, reprice 19 seats, delete a section) that means every coordinate, label, tier and feature comes back as it was. The acceptance test checks this byte for byte through the exported JSON.
- Gestures are one step each: a drag-move, a burst of arrow-key nudges, a slider drag (consecutive changes with the same label within one second are merged), and a colour-picker drag.
- Making a new edit after undoing clears the redo stack.
- Selection isn't part of history, but seats that no longer exist after an undo are dropped from it.
- History keeps the last 200 steps and is not saved across reloads.
- Importing a venue and **Reset demo** are undoable steps too.

## Persistence

The store uses Zustand's `persist` middleware with the key `seatmap-studio:v1` in `localStorage`. It saves the venue and the Draw-row defaults on every change.

On load the saved venue is run through the same validation as an import. If it fails (hand-edited storage, an old incompatible format) the seeded venue is used instead and the bad save is overwritten on the next edit. Theme and tour progress are stored separately (`seatmap-studio:theme`, `seatmap-studio:tour`).

To start over, use **Reset demo** in the status bar (undoable), or clear the site's storage.

## Buyer embed walkthrough

1. Build or import your venue in the studio.
2. Open **Buyer preview** to check it as a customer would. *Sold* simulates sales in small bookings (wheelchair spaces are never sold), *Max seats* sets the selection cap, and *Select by seat ID* selects a seat by its ID through the controlled `selectedSeatIds` prop. The **Events** card logs each `onSelectionChange` and rejection.
3. Open **Import / export** and click **Download `<venue-id>.json`**.
4. In your app:

```bash
npm install react-seatmap-kit   # once it's published; until then copy vendor/react-seatmap-kit
```

```tsx
import { useState } from 'react';
import { SeatPicker, assertValidVenue, type AvailabilityBySeatId } from 'react-seatmap-kit';
import 'react-seatmap-kit/styles.css';
import venueJson from './lantern-hall.json';

// JSON imports are typed loosely; validate once at module load and get a typed Venue back.
const venue = assertValidVenue(venueJson);

export function Checkout({ availability }: { availability: AvailabilityBySeatId }) {
  const [ids, setIds] = useState<string[]>([]);
  return (
    <SeatPicker
      venue={venue}
      availabilityBySeatId={availability}
      selectedSeatIds={ids}
      onSelectionChange={setIds}
      maxSelection={6}
      summaryFooter={<button disabled={ids.length === 0}>Continue</button>}
    />
  );
}
```

5. Feed `availabilityBySeatId` from your backend, keyed by the seat IDs in the file. Seats missing from the map are treated as unavailable by the kit, so a partial feed can't oversell.
6. When you change the layout later, keep existing seat IDs (the studio does this for you) so open orders still match.

## Code map

| Path | What |
| --- | --- |
| `src/core/schema.ts` | Zod schemas, cross-reference checks, `parseVenue`, `parseVenueJson`, `serializeVenue`, `toStudioFile`. |
| `src/core/geometry.ts` | Arc layout, seat counts, curve measurement, snapping, rectangles. |
| `src/core/commands.ts` | Pure venue edits: rows, seats, sections, tiers, venue settings. |
| `src/core/ids.ts` | Row letters, slugs, unique ID allocation. |
| `src/core/history.ts` | Named snapshot history: `record`, `undo`, `redo`, `jumpTo`. |
| `src/store/studio.ts` | Zustand store: venue, history, selection, tool, persistence, import. |
| `src/editor/` | Canvas (SVG, gestures, camera), tool rail, inspector, history panel, tour, shortcuts. |
| `src/views/` | Buyer preview and import/export views. |
| `src/seed/lanternHall.ts` | The seeded demo venue, built with the same commands. `npm run seed` regenerates `examples/lantern-hall.json`. |
| `vendor/react-seatmap-kit/` | Pinned copy of the kit's source until it's on npm. |
| `e2e/studio.spec.ts` | Playwright acceptance tests. |
