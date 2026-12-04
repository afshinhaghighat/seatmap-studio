# Case study: building Seatmap Studio

*A venue editor whose only job is to produce JSON that another library renders unchanged.*

## The brief

React Seatmap Kit already let buyers pick seats from a venue file. Nobody wanted to type that file by hand. The brief for Seatmap Studio was:

- Draw a row, adjust individual seats, and inspect the published buyer view.
- Serialize versioned venue geometry and price tiers to the kit's schema.
- Undo by storing edit commands or snapshots.
- Reject duplicate seat IDs at import and keep the current layout when validation fails.
- Ship a seeded demo with a short write-up of constraints, changes and evidence.

## Initial constraints

| Constraint | Why it mattered |
| --- | --- |
| **The kit's schema is fixed** (`schemaVersion: 1`, sections → rows → seats with `x`/`y`). | The editor couldn't invent its own model and convert on export. Any field the studio needed had to be derivable from the kit's data or kept out of the file. |
| **Seat IDs outlive the layout.** Orders, holds and availability feeds key on them. | Relabelling or renumbering must never change an ID, and a generated ID must never collide with an existing one. |
| **Undo must be exact.** The acceptance criterion: undoing a bulk row operation restores the original coordinates *and* price assignments. | Any undo that recomputes positions (for example "un-bend by the same amount") would drift by rounding. |
| **A bad import must change nothing.** | Validation has to complete before any state is touched, and it has to report every problem, not just the first. |
| **Static hosting only.** The demo runs on GitHub Pages. | No backend: persistence is in the browser, and the buyer preview must run the real kit client-side. |
| **The kit isn't on npm yet.** | The studio needed the kit's code for the preview and for cross-validation without a registry dependency. |

## Decisions

### 1. Edit the kit's `Venue` directly

The store holds a `Venue` and nothing else describes the document. Row curve and spacing aren't stored; they're **measured** from the seats when the Row panel opens (`measureRowCurve`, `measureSpacing`) and applied by re-laying the seats (`reshapeRow`).

*Trade-off:* a row whose seats were moved by hand reports an approximate curve. That's acceptable because the slider then re-lays the row cleanly. In return, export is just `JSON.stringify`, and there's no second format that can drift from the first.

The versioned envelope (`format: "seatmap-studio", formatVersion: 1`) exists for future migrations but is optional. A bare venue imports fine.

### 2. Snapshot undo with structural sharing, not inverse commands

The brief allowed either. Inverse commands (`moveSeats(+5)` undone by `moveSeats(-5)`) need an inverse for every operation, and some operations don't have a clean one: re-laying a row on a new arc, deleting a tier and reassigning its seats, an import.

Instead every command is a pure function `venue → venue` that copies only the path to what changed (`mapSeats` returns the same section and row objects when nothing in them changed). History stores `{ label, before, after }`. Undo puts `before` back.

*Why it's cheap:* bending row F creates one new row object and one new section object; the other 12 rows and 2 sections are shared between `before` and `after`. A unit test asserts this sharing directly (`moveSeats … shares untouched sections`).

*Why it's exact:* there's nothing to recompute. The acceptance test compares the exported JSON of row G before a bend-and-reprice, after it, and after two undos, and requires the first and last to be equal.

Each history entry still carries a human-readable label (`Draw row L (26 seats)`, `Set 19 seats to Premium`), which is what the History panel shows. So the user gets the "edit commands" view while the implementation stores snapshots.

### 3. Gestures are one undo step

Sending every pointer move of a drag through `run()` would turn one drag into dozens of history steps. So the store API is split:

- `preview(venue)` replaces the venue without recording (used during a drag or nudge burst),
- `commit(label, before)` records one entry when the gesture ends,
- `run(..., { coalesce: true })` merges consecutive same-label edits within a second (sliders, colour picker).

### 4. Validate everything, then swap

`parseVenue()` runs Zod for shape and then `referentialIssues()` for the rules Zod can't express (unique IDs at each level, seats pointing at real tiers). It returns either a typed venue or a list of `{ path, message }`. The store's `importJson()` only calls `loadVenue()` on success, so a failed import doesn't touch the venue, history or selection. A unit test asserts that the venue object is *the same reference* after a failed import.

The same function guards rehydration from `localStorage`, so a corrupt save falls back to the seed instead of crashing the app.

### 5. IDs are permanent and never reissued over a live one

`addRow` allocates `<section>-<label>` and `<row>-<n>` through `uniqueId()`, which appends `~2`, `~3`… if taken. `relabelRow`, `renumberRow` and `updateSeat({ label })` never touch `id`. The Seat panel shows the ID with a tooltip explaining why it can't be edited.

### 6. Vendor the kit, alias it by name

A pinned copy of the kit's `src/` lives in `vendor/react-seatmap-kit/`, and Vite and TypeScript alias `react-seatmap-kit` to it. Application code imports the real package name, so switching to npm later is deleting a folder and two config entries. The buyer preview is lazy-loaded so the kit and `d3-zoom` aren't in the editor's initial bundle.

## What changed while building it

The core design above held. These are the things that changed after the first working version, each found by a failing test or a screenshot review:

| Change | Trigger |
| --- | --- |
| `-0` coordinates normalised to `0`. | A geometry test comparing left-to-right and right-to-left rows failed on `-0 !== 0` in deep equality, which would also have shown up in exported JSON. |
| Double-click selection reads the last pressed seat. | Pointer capture retargets `dblclick` to the `<svg>`, so `event.target` was never a seat. Found while taking screenshots, now covered by the bulk-undo acceptance test, which starts with a double-click. |
| A warning for seats outside the sheet. | Drawing a row below the sheet produced seats the kit clips away. The status bar now counts them. |
| Draw-row history labels include the row and size. | "Draw row" ×5 in the History panel wasn't useful. The first fix renamed the entry after recording it, which mutated store state; it now computes the row first and records it once with the final label. |
| Price inputs reserve room for the currency code. | The first screenshots showed `68GBP` with the suffix on top of the number. |
| The phone layout hides secondary top-bar buttons. | At 390 px the top bar wrapped onto three lines. Undo stays available in the History panel. |
| The tour starts collapsed on phones and the fit leaves room for it on desktop. | The tour card covered the left boxes in the first screenshots. |

## Evidence

| Claim | Evidence |
| --- | --- |
| Exports are valid React Seatmap Kit venues. | `src/seed/lanternHall.test.ts` and `src/core/schema.test.ts` run the seed and a serialise/parse round trip through the kit's own `validateVenue()`. |
| Duplicate seat IDs are rejected and the layout is kept. | `schema.test.ts › rejects duplicate seat IDs…` (exact path and message); `studio.test.ts › keeps the current layout when an import fails` (same object reference, empty history); `e2e › a broken import is rejected and the current layout is kept` (exported JSON unchanged in the browser). |
| Undoing a bulk row operation restores coordinates and prices. | `studio.test.ts › undoing a bulk row operation…` (deep equality of row F after bend + respace + reprice + undo, and redo back); `e2e › undoing a bulk row operation…` (double-click row G, curve slider, reprice, two ⌘Z, exported JSON equal). |
| Export → reimport → select the same seat in the buyer preview. | `e2e › export a venue, reimport it, and select the same seat in buyer preview` downloads the file, loads a different venue, imports the download, checks the JSON matches, then selects `stalls-d-4` by ID and asserts the kit marks it `data-status="selected"`. |
| Edits persist and corrupt saves are ignored. | `e2e › edits survive a reload`; `studio.test.ts › persists the venue and ignores a corrupt save on rehydrate`. |
| Untouched data is shared between snapshots. | `commands.test.ts › moves only the given seats and shares untouched sections`. |

Test totals at release: 50 unit tests, 6 Playwright tests, typecheck and production build, all run in CI on Node 22 and 24. See [acceptance.md](./acceptance.md) to reproduce them.

## What I'd do next

- Section shapes beyond rows (tables, standing areas) once the kit's schema supports them.
- A "replace layout, keep IDs" import mode that matches seats by label so a venue can be redrawn without breaking orders.
- Persisting undo history in IndexedDB so it survives a reload.
- A diff view between two exports, for reviewing layout changes before they go live.
