import { exec } from "node:child_process";
import type { BrowserType } from "../../shared/types";

function escapeForDoubleQuotes(value: string): string {
  return value.replaceAll('"', '\\"');
}

/**
 * Builds the OS-specific command string used to open a URL.
 */
export function buildOpenCommands(browser: BrowserType, url: string, platform: NodeJS.Platform = process.platform): string {
  const safeUrl = escapeForDoubleQuotes(url);
  if (platform === "win32") {
    const exe =
      browser === "chrome"
        ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
        : browser === "brave"
          ? "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe"
          : browser === "edge"
            ? "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
            : browser === "firefox"
              ? "C:\\Program Files\\Mozilla Firefox\\firefox.exe"
              : null;

    return exe ? `cmd /c start "" "${exe}" "${safeUrl}"` : `cmd /c start "" "${safeUrl}"`;
  }

  if (platform === "darwin") {
    const app =
      browser === "chrome"
        ? "Google Chrome"
        : browser === "brave"
          ? "Brave Browser"
          : browser === "edge"
            ? "Microsoft Edge"
            : browser === "firefox"
              ? "Firefox"
              : null;
    return app ? `open -a "${escapeForDoubleQuotes(app)}" "${safeUrl}" || open "${safeUrl}"` : `open "${safeUrl}"`;
  }

  return `open "${safeUrl}"`;
}

function openInBrowser(browser: BrowserType, url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const command = buildOpenCommands(browser, url);
    exec(command, (error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

export class BrowserController {
  private currentBrowser: BrowserType | null = null;

  /** Opens a URL in the chosen desktop browser (each call may open a new tab/window per OS). */
  async navigate(browser: BrowserType, url: string): Promise<void> {
    this.currentBrowser = browser;
    await openInBrowser(browser, url);
  }

  async close(): Promise<void> {
    this.currentBrowser = null;
  }
}
