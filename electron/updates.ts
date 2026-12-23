import path from "node:path";
import { app, net, shell } from "electron";
import { autoUpdater } from "electron-updater";
import { downloadMacUpdate, type ReleaseFile } from "../src/main/macUpdate";
import type { AppUpdate } from "../src/shared/types";

const RELEASES = "https://github.com/stuchain/ig-unf/releases/download";
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

/** Looks for new versions in the background. The window asks for `current` and offers it when there is one. */
export class Updates {
  current: AppUpdate | null = null;
  private macFiles: ReleaseFile[] = [];

  start(): void {
    if (!app.isPackaged || !["win32", "darwin"].includes(process.platform)) return;
    const isMac = process.platform === "darwin";
    autoUpdater.logger = null;
    // Windows: downloaded in the background, installed on restart or when you close the app.
    autoUpdater.autoDownload = !isMac;
    autoUpdater.autoInstallOnAppQuit = !isMac;
    // Being offline or GitHub being down is no reason to interrupt; the next check tries again.
    autoUpdater.on("error", () => undefined);
    if (isMac) {
      autoUpdater.on("update-available", ({ version, files }) => {
        this.macFiles = files;
        this.current = { version, install: "drag" };
      });
    } else {
      autoUpdater.on("update-downloaded", ({ version }) => { this.current = { version, install: "restart" }; });
    }
    const check = () => void autoUpdater.checkForUpdates().catch(() => undefined);
    check();
    setInterval(check, CHECK_EVERY_MS);
  }

  async install(): Promise<void> {
    if (!this.current) throw new Error("There is no new version to install.");
    if (this.current.install === "restart") {
      setImmediate(() => autoUpdater.quitAndInstall(true, true));
      return;
    }
    const image = await downloadMacUpdate({
      releaseUrl: `${RELEASES}/v${this.current.version}`, files: this.macFiles, arch: process.arch,
      folder: path.join(app.getPath("temp"), "ig-unf-update"), fetch: (url) => net.fetch(url)
    });
    const problem = await shell.openPath(image);
    if (problem) throw new Error(`The new version could not be opened: ${problem}`);
    // macOS can't replace an app that is still open.
    setTimeout(() => app.quit(), 1000);
  }
}
