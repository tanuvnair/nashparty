import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 180_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    ...devices['Desktop Chrome'],
    // The lobby is a tall column. A short viewport makes Playwright's
    // scroll-into-view loop on the frosted game cards.
    viewport: { width: 1280, height: 1600 },
    reducedMotion: 'reduce',
    // The WebGPU stage readback stalls headless Chromium on this host, so
    // clicks never land. The suite checks the room, not the pixels.
    launchOptions: {
      args: ['--disable-gpu', '--disable-software-rasterizer'],
    },
  },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    timeout: 300_000,
    reuseExistingServer: process.env['CI'] !== 'true',
  },
});
