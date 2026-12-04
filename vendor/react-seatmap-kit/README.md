# Vendored: react-seatmap-kit

A pinned copy of the `src/` folder of
[afshinhaghighat/react-seatmap-kit](https://github.com/afshinhaghighat/react-seatmap-kit)
at commit `d21b665` (v0.1.0), MIT licensed (see `LICENSE` in this folder).

**Why it's vendored:** the kit isn't on npm yet. The studio needs it for two
things: the buyer preview (`<SeatPicker />`) and the cross-check that every
export passes the kit's own `validateVenue()`. `vite.config.ts` and
`tsconfig.json` alias the package name `react-seatmap-kit` to this folder, so
application code already imports it by its real name.

**Switching to npm once it's published:**

```bash
npm install react-seatmap-kit
rm -rf vendor/react-seatmap-kit
```

then delete the three `react-seatmap-kit` aliases in `vite.config.ts` and the
`paths` entries in `tsconfig.json`. No application code changes.

**Updating the copy:**

```bash
git clone --depth 1 https://github.com/afshinhaghighat/react-seatmap-kit /tmp/rsk
rm -rf vendor/react-seatmap-kit/src && cp -r /tmp/rsk/src vendor/react-seatmap-kit/
rm vendor/react-seatmap-kit/src/*.test.*
```

and update the commit hash above.
