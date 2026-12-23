import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { BrowserType } from "../shared/types";

type ExternalBrowser = Exclude<BrowserType, "embedded" | "default">;

const WINDOWS_PATHS: Record<ExternalBrowser, string> = {
  chrome: "Google\\Chrome\\Application\\chrome.exe",
  brave: "BraveSoftware\\Brave-Browser\\Application\\brave.exe",
  firefox: "Mozilla Firefox\\firefox.exe",
  edge: "Microsoft\\Edge\\Application\\msedge.exe"
};
const MAC_APPS: Record<ExternalBrowser, string> = { chrome: "Google Chrome", brave: "Brave Browser", firefox: "Firefox", edge: "Microsoft Edge" };
const LINUX_COMMANDS: Record<ExternalBrowser, string> = { chrome: "google-chrome", brave: "brave-browser", firefox: "firefox", edge: "microsoft-edge" };

/** The program and arguments for a browser, or null when it is not installed. Never goes through a shell. */
export function browserCommand(
  browser: ExternalBrowser, url: string, platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env, exists: (file: string) => boolean = fs.existsSync
): { command: string; args: string[] } | null {
  if (platform === "darwin") return { command: "/usr/bin/open", args: ["-a", MAC_APPS[browser], url] };
  if (platform === "win32") {
    const program = [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA]
      .flatMap((root) => (root ? [path.win32.join(root, WINDOWS_PATHS[browser])] : []))
      .find(exists);
    return program ? { command: program, args: [url] } : null;
  }
  return { command: LINUX_COMMANDS[browser], args: [url] };
}

/** Opens a profile in the chosen browser, or in the default one when that is not possible. */
export async function openInBrowser(browser: BrowserType, url: string, openDefault: (url: string) => Promise<void>): Promise<void> {
  if (browser === "embedded" || browser === "default") return openDefault(url);
  const target = browserCommand(browser, url);
  if (!target || !(await started(target))) await openDefault(url);
}

function started({ command, args }: { command: string; args: string[] }): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { detached: true, stdio: "ignore" });
    child.once("error", () => resolve(false));
    // `open` on a Mac exits with an error when the browser is not installed.
    child.once("exit", (code) => resolve(code === 0));
    setTimeout(() => { child.unref(); resolve(true); }, 1500).unref();
  });
}
