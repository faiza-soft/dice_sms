import { defineConfig, devices } from '@playwright/test';

// No webServer entry here on purpose — the app this drives is the real
// multi-container docker-compose dev stack (frontend + backend + postgres +
// redis + rabbitmq), not something Playwright could reasonably start/stop
// itself. Precondition: `docker compose up -d` already running, same as
// every manual verification pass this project has used all along.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false, // the signup/rent/wallet flow shares one real DB — run serially, not racing itself
  retries: 0,
  workers: 1,
  reporter: [['list']],
  // Generous on purpose: against `next dev` (Turbopack), each API route
  // handler this flow touches (signup, login, rentals, wallet, ...) compiles
  // on-demand the first time anything hits it after a restart, which alone
  // can take several seconds per route — on top of the real ~3-12s the mock
  // provider itself takes to deliver a code. A production build pays none of
  // this; it's purely a dev-server characteristic.
  timeout: 300_000,
  expect: { timeout: 60_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3001',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
