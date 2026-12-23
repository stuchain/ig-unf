import { defineConfig } from "@playwright/test";

// These tests open the built desktop app, so no browser download is needed.
// GitHub's Intel Macs are about three times slower than other computers, so the waits are generous.
export default defineConfig({ testDir: "tests/e2e", timeout: 120_000, expect: { timeout: 20_000 }, workers: 1, reporter: "list", forbidOnly: Boolean(process.env.CI) });
