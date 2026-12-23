/** @vitest-environment node */
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { downloadMacUpdate } from "./macUpdate";

let folder: string;
beforeEach(async () => { folder = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-update-")); });
afterEach(() => fs.rm(folder, { recursive: true, force: true }));

const sha512 = (text: string) => createHash("sha512").update(text).digest("base64");
const files = [{ url: "ig-unf-2.0.0-mac-x64.dmg", sha512: sha512("intel") }, { url: "ig-unf-2.0.0-mac-arm64.dmg", sha512: sha512("apple") }];
const download = (fetch: (url: string) => Promise<Response>, arch = "arm64") =>
  downloadMacUpdate({ releaseUrl: "https://example.com/v2.0.0", files, arch, folder, fetch });

it("saves the image for this kind of Mac", async () => {
  const fetch = vi.fn(async () => new Response("apple"));
  expect(await fs.readFile(await download(fetch), "utf8")).toBe("apple");
  expect(fetch).toHaveBeenCalledWith("https://example.com/v2.0.0/ig-unf-2.0.0-mac-arm64.dmg");
});
it("refuses a damaged, missing or unsuitable download", async () => {
  await expect(download(async () => new Response("appl"))).rejects.toThrow(/damaged/);
  await expect(download(async () => new Response("", { status: 404 }))).rejects.toThrow(/404/);
  await expect(download(async () => new Response("apple"), "ppc")).rejects.toThrow(/no download/);
  expect(await fs.readdir(folder)).toEqual([]);
});
