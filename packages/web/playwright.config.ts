import { defineConfig, devices } from '@playwright/test'

// End-to-end flows against the dev server. A 10-inch tablet in landscape is
// the main target, so that's the viewport.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // A stuck flow fails rather than holding up CI. The whole suite takes about 5 minutes on CI (#366).
  timeout: 30_000,
  globalTimeout: 10 * 60_000,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    command: 'pnpm exec vite --port 5173 --strictPort',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
  },
})
