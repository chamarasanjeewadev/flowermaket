import { defineConfig, devices } from "@playwright/test";

/**
 * E2E tests for the supplier portal. There is no staging project, so by default
 * they run against production (supplier.flowermarket.lk); the journey test
 * creates a throwaway +e2e account and deletes it afterwards (see e2e/supplier/db.ts).
 * Override with E2E_SUPPLIER_URL=http://localhost:3001 to test a local build.
 */
const baseURL = process.env.E2E_SUPPLIER_URL ?? "https://supplier.flowermarket.lk";

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "e2e/report" }]],
  use: {
    baseURL,
    // Portal defaults to Sinhala; tests assert English copy.
    storageState: {
      cookies: [{ name: "locale", value: "en", domain: new URL(baseURL).hostname, path: "/", expires: -1, httpOnly: false, secure: false, sameSite: "Lax" }],
      origins: [],
    },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  outputDir: "e2e/results",
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    // Most growers sign up from a phone.
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});
