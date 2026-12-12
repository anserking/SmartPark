import { defineConfig } from '@playwright/test';

// Uses the Edge already installed on the machine so no browser has to be downloaded.
// In CI, run `npx playwright install --with-deps chromium` and leave PW_CHANNEL unset.
const channel = process.env.PW_CHANNEL ?? (process.env.CI ? undefined : 'msedge');
const port = 5199;

const phone = { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true };
const desktop = { viewport: { width: 1280, height: 800 } };

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    channel,
    trace: 'retain-on-failure',
    // Stubs only see page requests, so keep the service worker out except in the test that needs it.
    serviceWorkers: 'block',
    permissions: ['geolocation'],
    geolocation: { latitude: 24.8138, longitude: 67.0257 },
  },
  webServer: {
    // The production build, as Vercel serves it: no dev-server reloads, and the service worker is real.
    command: `npm run build && npx vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    // The Maps script and every /api call are stubbed by the tests; this key is never sent anywhere.
    env: { VITE_GOOGLE_MAPS_API_KEY: 'e2e-test-key' },
  },
  projects: [
    { name: 'phone-light', use: { ...phone, colorScheme: 'light' } },
    { name: 'phone-dark', use: { ...phone, colorScheme: 'dark' } },
    { name: 'desktop-light', use: { ...desktop, colorScheme: 'light' } },
    { name: 'desktop-dark', use: { ...desktop, colorScheme: 'dark' } },
  ],
});
