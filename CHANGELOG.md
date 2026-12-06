# Changelog

## Unreleased

- Demo: refreshed color palette (blueprint blue and cyan) and typography (DM Sans).
- Demo: icons now come from Lucide.

## 0.1.0 · 2026-12-04

First release.

- Editor: click-and-drag curved rows with live seat-count preview, grid snap and level lock.
- Seat editing: label, tier, exact coordinates, drag and arrow-key moves, wheelchair, companion, step-free, aisle and restricted-view markers.
- Row tools: bend, respace, renumber (either direction, odd numbers), rename, move section, duplicate.
- Venue settings, price tiers (colour, price, seat counts) and sections.
- Named snapshot undo/redo with a clickable History panel; gestures and slider drags are one step each.
- Import with full Zod + cross-reference validation; failed imports change nothing and list every issue.
- Export as a React Seatmap Kit venue or a versioned studio file.
- Buyer preview with React Seatmap Kit, simulated sales, select-by-ID and an event log.
- Local persistence with validated rehydration.
- Seeded demo venue *The Lantern Hall*, guided tour, light and dark themes, phone layout.
- 50 unit tests and 6 Playwright acceptance tests; CI on Node 22 and 24; GitHub Pages deploy.
