import { defineConfig } from "@playwright/test";

/**
 * Essential user journeys against a real API + PostgreSQL test database.
 * Requires TEST_DATABASE_URL (see .env.example). The API test DB is reset and
 * seeded with fictional demo data on start.
 * Browser: set PW_CHROME_PATH to use an installed Chrome, otherwise run `npx playwright install chromium`.
 */
const testDb = process.env.TEST_DATABASE_URL ?? "postgres://ddec:ddec_local_dev@localhost:5432/ddec_test";
const secret = "e2e-only-not-a-real-secret-0123456789abcdef";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 1,
  use: {
    baseURL: "http://localhost:3100",
    launchOptions: process.env.PW_CHROME_PATH ? { executablePath: process.env.PW_CHROME_PATH } : undefined,
    permissions: [], // no geolocation / notification / microphone grants by default
  },
  webServer: [
    {
      command: "pnpm --filter @ddec/api exec tsx e2e-server.ts",
      cwd: "../..",
      port: 4100,
      env: {
        DATABASE_URL: testDb,
        REPORTER_REF_SECRET: secret,
        TOKEN_PEPPER: secret,
        API_PORT: "4100",
        CORS_ORIGINS: "http://localhost:3100",
        NODE_ENV: "test",
        DEMO_MODE_ENABLED: "true",
      },
      reuseExistingServer: false,
    },
    {
      command: "npx next build && npx next start -p 3100",
      port: 3100,
      env: { API_INTERNAL_URL: "http://localhost:4100" },
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
});
