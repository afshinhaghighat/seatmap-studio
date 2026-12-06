<div align="center">

# Seatmap Studio

**A browser venue editor for theatre seat maps that exports straight to [React Seatmap Kit](https://github.com/afshinhaghighat/react-seatmap-kit).**

[![CI](https://github.com/afshinhaghighat/seatmap-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/afshinhaghighat/seatmap-studio/actions/workflows/ci.yml)
[![Pages](https://github.com/afshinhaghighat/seatmap-studio/actions/workflows/pages.yml/badge.svg)](https://afshinhaghighat.github.io/seatmap-studio/)
[![types](https://img.shields.io/badge/types-TypeScript-3178c6)](./tsconfig.json)
[![license](https://img.shields.io/github/license/afshinhaghighat/seatmap-studio?color=e2572f)](./LICENSE)

[**Open the live studio**](https://afshinhaghighat.github.io/seatmap-studio/) ·
[Quickstart](#quickstart) ·
[Reference](./docs/reference.md) ·
[Case study](./docs/case-study.md) ·
[Acceptance checks](./docs/acceptance.md)

<a href="https://afshinhaghighat.github.io/seatmap-studio/"><img src="./docs/assets/editor-2026-12-05.webp" alt="Seatmap Studio editor: a curved theatre plan on a blueprint grid, a new row being drawn with a 23-seat ghost preview, and the row tool settings in the inspector" width="100%" /></a>

</div>

## What it is

Seatmap Studio is a single-page React app for **building the seat map** that a ticketing checkout later shows to customers. You draw rows by dragging across a sheet, bend and respace them, fix individual seats, assign price tiers and accessibility markers, and export a JSON file that `react-seatmap-kit` renders with no adapter.

It's the authoring half of a pair:

| | Seatmap Studio (this repo) | React Seatmap Kit |
| --- | --- | --- |
| Who uses it | Venue staff, box office, developers | Ticket buyers |
| What it does | Creates and edits venue geometry | Lets buyers pick seats |
| Output / input | `venue.json` (schemaVersion 1) | `venue.json` (schemaVersion 1) |

## What it's for

Hand-writing seat coordinates is slow and error-prone: a 300-seat house is 300 objects with `x`, `y`, IDs, labels and tiers that must all agree. The studio gives you:

- **Click-and-drag rows.** Drag from one end to the other; a ghost shows the seat count and curve before you let go. Seats are spaced evenly *along the arc* and numbered from house left.
- **Per-seat control.** Relabel a seat, change its tier, type exact coordinates, nudge with arrow keys, or drag a selection. Mark wheelchair spaces, companion seats, step-free routes, aisle seats and restricted views.
- **Bulk row tools.** Bend, respace, renumber (right to left, odd numbers), rename, move between sections and duplicate a whole row.
- **Undo for everything.** Every edit is a named step in a History panel. Click any step to travel back. Undoing a bulk operation restores coordinates and prices exactly.
- **Safe import.** Imports are validated in full with Zod and cross-reference checks (duplicate seat IDs, unknown price tiers). If anything is wrong, nothing changes, and every problem is listed with its JSON path.
- **Buyer preview.** The current document rendered by the real `<SeatPicker />` with simulated sales, so you see exactly what customers will see.
- **Local persistence.** Your work is saved in the browser and survives reloads. A corrupt save never replaces the working venue.

## Quickstart

### Use the hosted studio

Open **https://afshinhaghighat.github.io/seatmap-studio/**. It loads with a seeded venue, *The Lantern Hall* (285 seats in stalls, circle and boxes), and a seven-step guided tour.

### Run it locally

Requires Node 20 or newer.

```bash
git clone https://github.com/afshinhaghighat/seatmap-studio.git
cd seatmap-studio
npm ci
npm run dev
```

Open http://localhost:5173/seatmap-studio/. Expected: the editor with *The Lantern Hall* on a white sheet over a blueprint grid, and a status bar reading `The Lantern Hall · 285 seats · valid schemaVersion 1`.

### Check everything

```bash
npm run typecheck   # strict TypeScript
npm test            # 50 unit tests: schema, geometry, commands, undo, store, seed
npm run build       # production build in dist/
npm run test:e2e    # 6 Playwright acceptance tests against the production build
```

The first `test:e2e` run on a new machine may need `npx playwright install chromium`.

## Worked example: from a drag to a buyer's checkout

1. Press <kbd>R</kbd> (or pick **Draw row** in the tool rail). In the inspector, set *Section: Stalls*, *Price tier: Standard*, *Spacing: 26*, *Curve: +24*.
2. Drag across the empty space below the circle. The ghost reads, for example, **26 seats**. Release.
3. The new row is selected. History shows `Draw row L (26 seats)`, and the status bar shows `311 seats`.
4. Click seat 1 of the new row and switch on **Wheelchair space**. It turns into a square.
5. Open **Import / export**. The *Venue JSON* tab now contains the new row:

```json
{
  "id": "stalls-l",
  "label": "L",
  "seats": [
    { "id": "stalls-l-1", "label": "1", "x": 330, "y": 700, "priceTierId": "standard", "features": ["wheelchair"] },
    { "id": "stalls-l-2", "label": "2", "x": 355.9, "y": 702.3, "priceTierId": "standard" }
  ]
}
```

(Coordinates depend on where you dragged.)

6. Click **Download lantern-hall.json** and hand it to your checkout:

```tsx
import { useState } from 'react';
import { SeatPicker, assertValidVenue } from 'react-seatmap-kit';
import 'react-seatmap-kit/styles.css';
import venueJson from './lantern-hall.json';

const venue = assertValidVenue(venueJson); // typed Venue, throws on a broken file

export function ChooseSeats({ availability }) {
  const [ids, setIds] = useState<string[]>([]);
  return (
    <SeatPicker
      venue={venue}
      availabilityBySeatId={availability}
      selectedSeatIds={ids}
      onSelectionChange={setIds}
      maxSelection={6}
    />
  );
}
```

7. Or open **Buyer preview** in the studio, type `stalls-l-1` into *Select by seat ID*, and press **Select**: the kit shows *Stalls, Row L, Seat 1* as selected.

## Screens

<p align="center">
  <img src="./docs/assets/dark-row-2026-12-05.webp" alt="Dark blueprint theme: row G selected and bent with the curve slider, the row inspector showing spacing, curve, renumber and duplicate controls" width="49%" />
  <img src="./docs/assets/buyer-preview-2026-12-05.webp" alt="Buyer preview: the exported venue rendered by React Seatmap Kit with simulated sales, two seats selected, live props and an event log" width="49%" />
</p>
<p align="center">
  <img src="./docs/assets/import-rejected-2026-12-05.webp" alt="Import panel rejecting a file with duplicate seat IDs, listing the JSON path, and confirming the current layout is unchanged" width="74%" />
  &nbsp;
  <img src="./docs/assets/phone-2026-12-05.webp" alt="The studio on a phone: tool rail above the plan, inspector below" width="22%" />
</p>

## How it works

```
 pointer / keyboard ──► Canvas & Inspector ──► store.run(label, fn)
                                                   │
                     pure command (venue → venue)  ▼
              src/core/commands.ts ──► new venue, untouched rows shared
                                                   │
                     history.record(label, before, after)
                                                   │
             ┌──────────────── Zustand store ──────┴───────────────┐
             │ venue · history · selection · tool · rowDefaults    │
             └───────┬──────────────────────┬──────────────────────┘
                     │ persist (validated)  │ serializeVenue()
                     ▼                      ▼
               localStorage           venue.json ──► <SeatPicker />
```

- **One document format.** The studio edits a React Seatmap Kit `Venue` directly (`schemaVersion: 1`). Export is `JSON.stringify`; there's no conversion step to drift. A *studio file* option wraps the same venue in `{ format: "seatmap-studio", formatVersion: 1, venue }` so later releases can migrate saves.
- **Pure commands.** Every edit (`addRow`, `reshapeRow`, `setSeatTier`, `deleteSeats`, …) is a function `venue → venue` in `src/core/commands.ts`. They're framework-free and unit-tested.
- **Snapshot undo with structural sharing.** The store records `{ label, before, after }` for each command. Because commands copy only the sections, rows and seats they touch, a snapshot costs roughly the size of the changed rows. Undo is "put `before` back", so it can't drift from what was there. Drags and slider moves are applied live and recorded once when the gesture ends.
- **Validation at the boundary.** `src/core/schema.ts` defines Zod schemas mirroring the kit's types, plus cross-reference checks Zod can't express (unique IDs at every level, seats pointing at real tiers). It runs on import and on rehydrating a local save. The unit tests also run every exported venue through the kit's own `validateVenue()`.
- **Geometry.** `src/core/geometry.ts` lays seats on a circular arc defined by its endpoints and *sagitta* (the bow), spacing them by angle so gaps are even along the curve.

The full design, constraints and trade-offs are in the [case study](./docs/case-study.md).

## Documentation

| Document | What's in it |
| --- | --- |
| [Reference](./docs/reference.md) | Editor controls and shortcuts, export schema, ID rules, undo behaviour, persistence, buyer embed walkthrough |
| [Case study](./docs/case-study.md) | Initial constraints, decisions, what changed while building it, and the evidence for each claim |
| [Acceptance checks](./docs/acceptance.md) | How to reproduce each acceptance criterion by hand and with the automated tests |
| [`examples/`](./examples) | The seeded venue, a studio save file and two deliberately broken fixtures |
| [Changelog](./CHANGELOG.md) · [Contributing](./CONTRIBUTING.md) | Release notes and local development |

## Known limitations

- **Rows only.** There are no table, standing-area or free-form polygon sections yet; the kit's schema doesn't have them either.
- **Arc rows.** Rows are straight or circular arcs. S-curves and per-row elliptical shapes need several rows or manual seat moves.
- **One document at a time,** stored in one browser. There's no cloud sync or multi-user editing; use export and import to move work between machines.
- **Undo history is per session.** The venue survives a reload; the History list doesn't.
- **Seats outside the sheet** are allowed while you work (the status bar warns), but buyers won't see them because the kit clips to the venue's `viewBox`.
- **React Seatmap Kit is vendored** under `vendor/` until it's on npm. See [vendor/react-seatmap-kit/README.md](./vendor/react-seatmap-kit/README.md) for how to switch.
- **Not an npm package.** This is an app. The framework-free core (`src/core/`) is small and copyable if you want the commands or schema elsewhere.

## Tech

React 19, TypeScript (strict), SVG, Zustand 5 (with `persist`), Zod 4, Vite 8, Vitest 5, Playwright. Font: DM Sans.

## Changelog and versions

Every merged change is logged in [CHANGELOG.md](CHANGELOG.md), and each version is tagged with a [GitHub release](https://github.com/afshinhaghighat/seatmap-studio/releases). Fixes are patch releases and new features are minor releases; while the version is 0.x, a breaking change is a minor release marked **Breaking:** in the changelog. Each pull request adds a changeset (`npx changeset`); see [RELEASING.md](RELEASING.md).

## License

[MIT](./LICENSE) © [Afshin Haghighatnia](https://afshin.dev)
