# Acceptance checks

How to reproduce each acceptance criterion, by hand in the live studio and with the automated tests, from a clean checkout.

## Setup from a clean checkout

```bash
git clone https://github.com/afshinhaghighat/seatmap-studio.git
cd seatmap-studio
npm ci
npx playwright install chromium   # first time only
```

Run everything:

```bash
npm run typecheck
npm test           # expect: Test Files 6 passed, Tests 50 passed
npm run test:e2e   # expect: 6 passed
```

`npm run test:e2e` builds the app and serves it with `vite preview` on port 4173 before running the browser tests.

## 1. Export a venue, reimport it, and select the same seat in buyer preview

**By hand** (https://afshinhaghighat.github.io/seatmap-studio/ or `npm run dev`):

1. Click seat **D4** in the stalls and change its label to `4★`.
2. Open **Import / export** and click **Download lantern-hall.json**.
3. Under *Try a sample*, click **Studio Theatre**. The status bar now says *Studio Theatre*.
4. Click **Choose file…** and pick the downloaded `lantern-hall.json`. Expect *Imported 285 seats from a React Seatmap Kit venue.*
5. Open **Buyer preview**, drag *Sold* to 0%, type `stalls-d-4` into *Select by seat ID* and press **Select**.
6. Expect *selectedSeatIds* to read `stalls-d-4`, the seat to show the kit's selected tick, and the summary to name *Row D*.

**Automated:** `e2e/studio.spec.ts › export a venue, reimport it, and select the same seat in buyer preview`.

## 2. Undoing a bulk row operation restores the original coordinates and price assignments

**By hand:**

1. Open **Import / export** and copy row G (`sections[0].rows[6]`) from the Venue JSON somewhere.
2. Back in **Editor**, double-click any seat in row G. The **Row G** panel opens.
3. Drag **Curve** to −80, then click the **Premium** tier chip.
4. History shows *Bend row G* and *Set 19 seats to Premium*.
5. Press ⌘Z (Ctrl+Z) twice.
6. Row G in the Venue JSON matches what you copied, number for number.

**Automated:** `e2e/studio.spec.ts › undoing a bulk row operation…` and, at the store level, `src/store/studio.test.ts › undoing a bulk row operation…` (which also respaces the row and checks redo).

## 3. Duplicate seat IDs are rejected and the current layout is kept

**By hand:** in **Import / export**, click the **Duplicate seat IDs** sample. Expect a red panel: *Import rejected. Your current layout is unchanged.* with `sections[0].rows[1].seats[0].id Duplicate seat ID "main-A-1" (first used at sections[0].rows[0].seats[0])`. The export on the left still shows The Lantern Hall.

**Automated:** `e2e/studio.spec.ts › a broken import is rejected…`, `src/core/schema.test.ts › rejects duplicate seat IDs…`, `src/store/studio.test.ts › keeps the current layout when an import fails`.

## 4. The quickstart and main workflow

**By hand:** follow the README's [Quickstart](../README.md#quickstart) and [Worked example](../README.md#worked-example-from-a-drag-to-a-buyers-checkout). Drawing a row adds a `Draw row L (n seats)` entry to History and increases the status bar count; ⌘Z removes it.

**Automated:** `e2e/studio.spec.ts › draw a row, then undo it`, `› adjust a single seat…`, `› edits survive a reload`.

## Fixtures

| File | Expected result |
| --- | --- |
| `examples/lantern-hall.json` | Valid. 285 seats, 3 sections, 4 tiers. Regenerate with `npm run seed`. |
| `examples/studio-theatre.studio.json` | Valid studio save file wrapping a 6-seat venue. |
| `examples/broken-duplicate-ids.json` | Rejected: duplicate seat ID `main-A-1`. |
| `examples/broken-unknown-tier.json` | Rejected: seat refers to price tier `vip`, which doesn't exist. |
