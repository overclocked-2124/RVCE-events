import { defineConfig } from "playwright/test";

export default defineConfig({
  testDir: "./specs",
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  timeout: 90_000,
  use: {
    baseURL: process.env.RVCE_BASE_URL ?? "http://127.0.0.1:3208",
    headless: true,
    trace: "retain-on-failure",
  },
});
