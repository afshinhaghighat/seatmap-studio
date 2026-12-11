# Contributing

Thanks for taking a look. Issues and pull requests are welcome.

## Local setup

```bash
npm ci
npm run dev        # http://localhost:5173/seatmap-studio/
```

## Before opening a pull request

```bash
npm run typecheck
npm test
npm run test:e2e   # builds and serves the app on :4173
```

Then add a changeset with `npx changeset`: `patch` for fixes, docs and demo changes, `minor` for new features, with one line for the changelog. See [RELEASING.md](./RELEASING.md).

## Where things go

- New venue edits belong in `src/core/commands.ts` as pure `venue → venue` functions with unit tests. Call them from the UI through `useStudio.getState().run(label, fn)` so they're undoable.
- Schema rules belong in `src/core/schema.ts`. Anything the studio exports must still pass React Seatmap Kit's `validateVenue()`.
- If you change the seed venue, run `npm run seed` to update `examples/lantern-hall.json`.
- If you change the UI, refresh the README screenshots in `docs/assets/` with a new file name (GitHub caches images by URL).

## Commit style

Small commits with a type prefix: `feat:`, `fix:`, `docs:`, `test:`, `ci:`, `chore:`, `style:`, `refactor:`.
