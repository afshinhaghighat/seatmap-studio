import { defineConfig, devices } from '@playwright/test';

// Acceptance tests run against the production build served by `vite preview`.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4173/seatmap-studio/',
    trace: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173/seatmap-studio/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
