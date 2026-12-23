/** @vitest-environment node */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { UpdateState } from "../../shared/types";
import { isNewer, Updater } from "./updater";

let folder: string;
let latest: string;
const states: string[] = [];
const installer = { prepare: vi.fn(async (_version: string, _url: string, progress: (percent: number) => void) => { progress(50); return true; }), install: vi.fn(async () => undefined) };
const fetch = vi.fn(async () => Response.json({ tag_name: latest, body: "- Better" }));
const quit = vi.fn();
const make = (version = "1.0.0", withInstaller = true) =>
  new Updater({ version, folder, installer: withInstaller ? installer : undefined, fetch, quit, onChange: (state: UpdateState) => states.push(state.status) });

beforeEach(async () => {
  folder = path.join(await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-updater-")), "updates");
  latest = "v1.10.0";
  states.length = 0;
  vi.clearAllMocks();
});
afterEach(() => fs.rm(path.dirname(folder), { recursive: true, force: true }));

it("compares versions by number", () => {
  expect(isNewer("1.10.0", "1.9.9")).toBe(true);
  expect(isNewer("1.9.9", "1.10.0")).toBe(false);
  expect(isNewer("1.0.0", "1.0.0")).toBe(false);
});
it("downloads a newer version once and installs it when the app closes", async () => {
  const updater = make();
  await Promise.all([updater.check(), updater.check()]);
  expect(states).toEqual(["checking", "downloading", "downloading", "ready"]);
  expect(updater.getState()).toMatchObject({ version: "1.10.0", notes: "- Better", currentVersion: "1.0.0" });
  expect(installer.prepare.mock.calls[0][1]).toBe("https://github.com/stuchain/ig-unf/releases/download/v1.10.0");
  await updater.check();
  expect(installer.prepare).toHaveBeenCalledTimes(1);
  await updater.installAtQuit();
  await updater.installAtQuit();
  expect(installer.install.mock.calls).toEqual([[false]]);
});
it("opens the app again after Restart now", async () => {
  const updater = make();
  expect(() => updater.restart()).toThrow(/no new version/);
  await updater.check();
  updater.restart();
  expect(quit).toHaveBeenCalled();
  await updater.installAtQuit();
  expect(installer.install.mock.calls).toEqual([[true]]);
});
it("leaves the app alone when there is nothing newer, no connection or no installer", async () => {
  latest = "v1.0.0";
  const updater = make();
  await updater.check();
  expect(updater.getState().status).toBe("up-to-date");
  fetch.mockRejectedValueOnce(new Error("offline"));
  await updater.check();
  expect(updater.getState()).toMatchObject({ status: "failed", problem: "check" });
  await updater.installAtQuit();
  expect(installer.install).not.toHaveBeenCalled();
  const off = make("1.0.0", false);
  await off.check();
  expect(off.getState().status).toBe("off");
});
it("keeps a waiting version when a later check fails, and tries a failed download again", async () => {
  installer.prepare.mockRejectedValueOnce(new Error("damaged"));
  const updater = make();
  vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
  await updater.check();
  expect(updater.getState()).toMatchObject({ status: "failed", problem: "download" });
  await updater.check();
  fetch.mockRejectedValueOnce(new Error("offline"));
  await updater.check();
  expect(updater.getState().status).toBe("ready");
});
it("says so at the next start when an install did not work", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "setInterval"] });
  try {
    const updater = make();
    await updater.check();
    await updater.installAtQuit();
    const same = make();
    await same.start();
    expect(same.getState()).toMatchObject({ status: "failed", problem: "install", version: "1.10.0" });
    const again = make();
    await again.start();
    expect(again.getState().status).toBe("idle");
  } finally {
    vi.useRealTimers();
  }
});
