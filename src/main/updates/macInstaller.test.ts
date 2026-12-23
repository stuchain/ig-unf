/** @vitest-environment node */
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findReplaceableApp, prepareMacUpdate, swapAfterExit } from "./macInstaller";

let dir: string;
beforeEach(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-mac-")); });
afterEach(() => fs.rm(dir, { recursive: true, force: true }));
const exists = (file: string) => fs.access(file).then(() => true, () => false);

describe("preparing", () => {
  const zip = "zip content";
  const manifest = (content = zip) =>
    `version: 2.0.0\nfiles:\n  - url: ig-unf-2.0.0-mac-arm64.zip\n    sha512: ${createHash("sha512").update(content).digest("base64")}\n    size: ${content.length}\n`;
  /** Stands in for ditto: writes a small app in the shape of a real one. */
  const unpack = (version = "2.0.0", processor = 0x0100000c) => vi.fn(async (_program: string, args: string[]) => {
    const contents = path.join(args[3], "ig-unf.app", "Contents");
    await fs.mkdir(path.join(contents, "MacOS"), { recursive: true });
    await fs.writeFile(path.join(contents, "Info.plist"),
      `<plist><dict><key>CFBundleShortVersionString</key>\n<string>${version}</string><key>LSMinimumSystemVersion</key><string>12.0</string></dict></plist>`);
    const header = Buffer.alloc(8);
    header.writeUInt32LE(0xfeedfacf, 0);
    header.writeUInt32LE(processor, 4);
    await fs.writeFile(path.join(contents, "MacOS", "ig-unf"), header);
  });
  const prepare = (options: { yaml?: string; run?: ReturnType<typeof unpack>; systemVersion?: string } = {}) => prepareMacUpdate({
    version: "2.0.0", arch: "arm64", releaseUrl: "https://example.com/v2.0.0", folder: path.join(dir, "download"),
    systemVersion: options.systemVersion ?? "26.1", run: options.run ?? unpack(),
    fetch: async (url) => new Response(url.endsWith(".yml") ? options.yaml ?? manifest() : zip)
  });

  it("returns the checked new app", async () => {
    const app = await prepare();
    expect(app).toBe(path.join(dir, "download", "unpacked", "ig-unf.app"));
    expect(await exists(app)).toBe(true);
  });
  it.each([
    ["damaged", () => prepare({ yaml: manifest("zip c0ntent") }), /does not match/],
    ["longer than listed", () => prepare({ yaml: manifest("zip") }), /does not match/],
    ["another version", () => prepare({ run: unpack("1.0.0") }), /different version/],
    ["for Intel", () => prepare({ run: unpack("2.0.0", 0x01000007) }), /another kind of Mac/],
    ["for a newer macOS", () => prepare({ systemVersion: "11.7" }), /needs macOS 12.0/],
    ["not in the release", () => prepare({ yaml: "files: []" }), /does not list/]
  ])("refuses a download that is %s", async (_name, work, message) => {
    await expect(work()).rejects.toThrow(message);
    expect(await exists(path.join(dir, "download"))).toBe(false);
  });
});

it("only replaces an app it can write to, outside a disk image", async () => {
  const app = path.join(dir, "ig-unf.app");
  await fs.mkdir(app);
  expect(await findReplaceableApp(`${app}/Contents/MacOS/ig-unf`)).toBe(app);
  expect(await findReplaceableApp("/Volumes/ig-unf/ig-unf.app/Contents/MacOS/ig-unf")).toBeNull();
  expect(await findReplaceableApp("/private/var/AppTranslocation/x/ig-unf.app/Contents/MacOS/ig-unf")).toBeNull();
  expect(await findReplaceableApp("/usr/bin/ig-unf")).toBeNull();
});

describe.skipIf(process.platform === "win32")("swapping", () => {
  const setUp = async () => {
    const currentApp = path.join(dir, "My Apps", "ig-unf.app");
    const newApp = path.join(dir, "new", "ig-unf.app");
    for (const [app, text] of [[currentApp, "old"], [newApp, "new"]]) {
      await fs.mkdir(app, { recursive: true });
      await fs.writeFile(path.join(app, "version"), text);
    }
    // Stands in for the running app, and for macOS opening it again.
    const running = spawn("sleep", ["0.5"]);
    const opened = path.join(dir, "opened");
    const open = path.join(dir, "open.sh");
    await fs.writeFile(open, `#!/bin/sh\necho "$1" > "${opened}"\n`, { mode: 0o755 });
    return { currentApp, newApp, opened, options: { folder: dir, pid: running.pid!, currentApp, newApp, reopen: true, env: { ...process.env, IG_UNF_OPEN: open } } };
  };
  const version = (app: string) => fs.readFile(path.join(app, "version"), "utf8");

  it("waits for the app to close, replaces it and opens it", async () => {
    const { currentApp, opened, options } = await setUp();
    await swapAfterExit(options);
    expect(await version(currentApp)).toBe("old");
    await vi.waitFor(async () => expect((await fs.readFile(opened, "utf8")).trim()).toBe(currentApp), { timeout: 5000 });
    expect(await version(currentApp)).toBe("new");
    expect(await fs.readdir(path.dirname(currentApp))).toEqual(["ig-unf.app"]);
  });
  it("keeps the current app when the new one is missing", async () => {
    const { currentApp, newApp, opened, options } = await setUp();
    await fs.rm(newApp, { recursive: true });
    await swapAfterExit(options);
    await vi.waitFor(async () => expect(await exists(opened)).toBe(true), { timeout: 5000 });
    expect(await version(currentApp)).toBe("old");
  });
});

/** Set on GitHub's Mac after building: replaces a copy of the real app with the real download. */
const RELEASE = process.env.IG_UNF_RELEASE;
it.runIf(RELEASE)("replaces the real app with the packaged one", async () => {
  const run = promisify(execFile);
  const { version } = JSON.parse(await fs.readFile("package.json", "utf8")) as { version: string };
  const currentApp = path.join(dir, "ig-unf.app");
  await run("ditto", [path.join(RELEASE!, "mac-arm64", "ig-unf.app"), currentApp]);
  await fs.writeFile(path.join(currentApp, "old-copy"), "");
  const newApp = await prepareMacUpdate({
    version, arch: "arm64", releaseUrl: "https://example.com", folder: path.join(dir, "download"), systemVersion: "99.0", run,
    fetch: async (url) => new Response(await fs.readFile(path.join(RELEASE!, path.basename(url))))
  });
  await swapAfterExit({ folder: dir, pid: spawn("sleep", ["1"]).pid!, currentApp, newApp, reopen: false });
  await vi.waitFor(async () => expect(await fs.readFile(path.join(dir, "install.log"), "utf8")).toContain("Installed"), { timeout: 20_000 });
  expect(await exists(path.join(currentApp, "old-copy"))).toBe(false);
  await run("codesign", ["--verify", "--deep", "--strict", currentApp]);
  expect((await run("xattr", ["-r", currentApp])).stdout).not.toContain("com.apple.quarantine");
}, 120_000);
