import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const kit = resolve(import.meta.dirname, 'vendor/react-seatmap-kit/src');

// The studio is deployed to GitHub Pages at /seatmap-studio/.
// React Seatmap Kit is not on npm yet, so a pinned copy of its source lives in
// vendor/ and is aliased to the package name. See vendor/react-seatmap-kit/README.md.
export default defineConfig({
  base: process.env.STUDIO_BASE ?? '/seatmap-studio/',
  plugins: [react()],
  resolve: {
    alias: [
      { find: 'react-seatmap-kit/styles.css', replacement: `${kit}/styles.css` },
      { find: 'react-seatmap-kit/core', replacement: `${kit}/core.ts` },
      { find: /^react-seatmap-kit$/, replacement: `${kit}/index.ts` },
    ],
  },
  build: { outDir: 'dist', emptyOutDir: true },
  server: { port: 5173 },
  preview: { port: 4173 },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
