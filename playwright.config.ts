import { defineConfig } from "@playwright/test";

// These tests open the built desktop app, so no browser download is needed.
export default defineConfig({ testDir: "tests/e2e", timeout: 60_000, workers: 1, reporter: "list", forbidOnly: Boolean(process.env.CI) });
