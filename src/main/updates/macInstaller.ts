import { spawn as spawnProcess } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { load } from "js-yaml";

/*
 * Replaces the app on a Mac, the same way CuePoint does. Apple's own updater refuses apps without a paid
 * certificate, so the app downloads the new version, checks it, and a small script swaps it in after the
 * app has closed. Files an app downloads itself are not marked as "from the internet", so macOS opens the
 * new version without asking again.
 */

const APP = "ig-unf.app";
const MANIFEST_TIMEOUT_MS = 30_000;
const STALL_TIMEOUT_MS = 30_000;

/** The .app folder this copy runs from, or null when it can't be replaced (disk image, no permission). */
export async function findReplaceableApp(executable: string): Promise<string | null> {
  const end = executable.indexOf(".app/");
  if (end < 0) return null;
  const app = executable.slice(0, end + 4);
  if (app.startsWith("/Volumes/") || app.includes("/AppTranslocation/")) return null;
  try {
    await fs.access(path.dirname(app), fs.constants.W_OK);
    await fs.access(app, fs.constants.W_OK);
    return app;
  } catch {
    return null;
  }
}

export interface PrepareOptions {
  version: string;
  arch: "arm64" | "x64";
  /** Folder of the release's files, without a slash at the end. */
  releaseUrl: string;
  /** Where this version is unpacked. Emptied first, and again when anything is wrong. */
  folder: string;
  /** This Mac's version of macOS. */
  systemVersion: string;
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  run: (program: string, args: string[]) => Promise<unknown>;
  onProgress?: (percent: number) => void;
}

/** Downloads, checks and unpacks the new version. Returns the path of the new app. */
export async function prepareMacUpdate({ version, arch, releaseUrl, folder, systemVersion, fetch, run, onProgress }: PrepareOptions): Promise<string> {
  const name = `ig-unf-${version}-mac-${arch}.zip`;
  const manifest = await get(`${releaseUrl}/latest-mac.yml`, fetch, { signal: AbortSignal.timeout(MANIFEST_TIMEOUT_MS) });
  const expected = findFile(load(await manifest.text()), name);
  try {
    await fs.rm(folder, { recursive: true, force: true });
    await fs.mkdir(folder, { recursive: true });
    const zip = path.join(folder, name);
    await download(await get(`${releaseUrl}/${name}`, fetch), zip, expected, onProgress);
    const unpacked = path.join(folder, "unpacked");
    await run("ditto", ["-x", "-k", zip, unpacked]);
    await fs.rm(zip);
    const app = path.join(unpacked, APP);
    await checkApp(app, version, arch, systemVersion);
    return app;
  } catch (error) {
    await fs.rm(folder, { recursive: true, force: true });
    throw error;
  }
}

async function get(url: string, fetch: PrepareOptions["fetch"], init?: RequestInit): Promise<Response> {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  if (response.url && !response.url.startsWith("https://")) throw new Error("Updates are only downloaded over a secure connection.");
  return response;
}

function findFile(manifest: unknown, name: string): { sha512: string; size: number } {
  const files = (manifest as { files?: unknown } | null)?.files;
  const file = Array.isArray(files) ? files.find((entry) => entry?.url === name) : undefined;
  if (typeof file?.sha512 !== "string" || typeof file.size !== "number") throw new Error(`The release does not list ${name}.`);
  return file;
}

async function download(response: Response, target: string, expected: { sha512: string; size: number }, onProgress?: (percent: number) => void): Promise<void> {
  if (!response.body) throw new Error("The download was empty.");
  const reader = response.body.getReader();
  const file = await fs.open(target, "w");
  const hash = createHash("sha512");
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await withTimeout(reader.read(), STALL_TIMEOUT_MS);
      if (done) break;
      size += value.byteLength;
      if (size > expected.size) break;
      hash.update(value);
      await file.write(value);
      onProgress?.(Math.floor((size / expected.size) * 100));
    }
  } finally {
    void reader.cancel().catch(() => undefined);
    await file.close();
  }
  if (size !== expected.size || hash.digest("base64") !== expected.sha512) throw new Error("The download does not match the release.");
}

async function withTimeout<T>(work: Promise<T>, milliseconds: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new Error("The download stalled.")), milliseconds); });
  try { return await Promise.race([work, timeout]); }
  finally { clearTimeout(timer); }
}

/** Makes sure the download is the expected version, for this Mac, before it may replace anything. */
async function checkApp(app: string, version: string, arch: "arm64" | "x64", systemVersion: string): Promise<void> {
  if (!(await fs.lstat(app)).isDirectory()) throw new Error("The download does not contain the app.");
  const plist = await fs.readFile(path.join(app, "Contents", "Info.plist"), "utf8");
  const value = (key: string) => new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`).exec(plist)?.[1];
  if (value("CFBundleShortVersionString") !== version) throw new Error("The download is a different version.");
  const needed = value("LSMinimumSystemVersion");
  if (needed && systemVersion.localeCompare(needed, "en", { numeric: true }) < 0) throw new Error(`Version ${version} needs macOS ${needed}.`);
  const program = await fs.open(path.join(app, "Contents", "MacOS", "ig-unf"));
  try {
    // The first bytes of a Mac program: a fixed number, then the kind of processor.
    const { buffer } = await program.read(Buffer.alloc(8), 0, 8, 0);
    const processor = buffer.readUInt32LE(0) === 0xfeedfacf ? buffer.readUInt32LE(4) : 0;
    if (processor !== (arch === "arm64" ? 0x0100000c : 0x01000007)) throw new Error("The download is for another kind of Mac.");
  } finally {
    await program.close();
  }
}

/** Arguments: process to wait for, current app, new app, 1 to open the app afterwards. The old app is put back if anything fails. */
const SWAP_SCRIPT = `#!/bin/sh
pid="$1"; old="$2"; new="$3"; reopen="$4"
backup="$old.previous"
note() { printf '%s %s\\n' "$(date '+%Y-%m-%dT%H:%M:%S')" "$*" >> "$(dirname "$0")/install.log"; }
finish() { note "$1"; [ "$reopen" = "1" ] && "\${IG_UNF_OPEN:-open}" "$old"; exit "$2"; }

waited=0
while kill -0 "$pid" 2>/dev/null; do
  waited=$((waited + 1))
  [ "$waited" -ge 300 ] && finish "The app did not close, nothing was changed" 1
  sleep 0.2
done

# An earlier run that was cut off between its two moves left the app here.
[ ! -e "$old" ] && [ -e "$backup" ] && mv "$backup" "$old"
[ -d "$new" ] || finish "The new version is missing, nothing was changed" 1
rm -rf "$backup"
mv "$old" "$backup" || finish "The current app could not be moved, nothing was changed" 1
if ! mv "$new" "$old"; then
  rm -rf "$old"
  mv "$backup" "$old"
  finish "The new version could not be moved in, the current one was put back" 1
fi
rm -rf "$backup"
finish "Installed" 0
`;

/** Starts the script that swaps the apps once this process has ended. */
export async function swapAfterExit(options: { folder: string; pid: number; currentApp: string; newApp: string; reopen: boolean; env?: NodeJS.ProcessEnv }): Promise<void> {
  const script = path.join(options.folder, "install.sh");
  await fs.writeFile(script, SWAP_SCRIPT, { mode: 0o755 });
  const child = spawnProcess("/bin/sh", [script, String(options.pid), options.currentApp, options.newApp, options.reopen ? "1" : "0"],
    { detached: true, stdio: "ignore", env: options.env ?? process.env });
  await new Promise<void>((resolve, reject) => { child.once("spawn", resolve); child.once("error", reject); });
  child.unref();
}
