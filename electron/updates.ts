import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { app, net } from "electron";
import { autoUpdater } from "electron-updater";
import { findReplaceableApp, prepareMacUpdate, swapAfterExit } from "../src/main/updates/macInstaller";
import { Updater, type Installer } from "../src/main/updates/updater";
import type { UpdateState } from "../src/shared/types";

const run = promisify(execFile);
const fetch = (url: string, init?: RequestInit) => net.fetch(url, init);

export function createUpdater(onChange: (state: UpdateState) => void): Updater {
  const folder = path.join(app.getPath("userData"), "updates");
  const installer = !app.isPackaged ? undefined
    : process.platform === "win32" ? windowsInstaller()
    : process.platform === "darwin" ? macInstaller(folder)
    : undefined;
  return new Updater({ version: app.getVersion(), folder, installer, fetch, onChange, quit: () => app.quit() });
}

function windowsInstaller(): Installer {
  // The Updater chooses the version and the moment. electron-updater downloads, checks and runs the installer.
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.logger = null;
  let onProgress: (percent: number) => void = () => undefined;
  autoUpdater.on("download-progress", ({ percent }) => onProgress(Math.floor(percent)));
  // Failures also reject the calls below. Without a listener this event would crash the app.
  autoUpdater.on("error", () => undefined);
  return {
    async prepare(version, releaseUrl, progress) {
      onProgress = progress;
      autoUpdater.setFeedURL({ provider: "generic", url: releaseUrl });
      const found = await autoUpdater.checkForUpdates();
      if (found?.updateInfo.version !== version) throw new Error("The release's files are for a different version.");
      await autoUpdater.downloadUpdate();
      return true;
    },
    async install(reopen) { autoUpdater.quitAndInstall(true, reopen); }
  };
}

function macInstaller(folder: string): Installer {
  let swap: { currentApp: string; newApp: string } | undefined;
  return {
    async prepare(version, releaseUrl, onProgress) {
      const currentApp = await findReplaceableApp(app.getPath("exe"));
      if (!currentApp) return false;
      // The Intel version running on an Apple chip is replaced by the faster Apple one.
      const arch = process.arch === "arm64" || app.runningUnderARM64Translation ? "arm64" : "x64";
      const newApp = await prepareMacUpdate({
        version, arch, releaseUrl, folder: path.join(folder, "download"), systemVersion: process.getSystemVersion(), fetch, run, onProgress
      });
      swap = { currentApp, newApp };
      return true;
    },
    async install(reopen) {
      if (swap) await swapAfterExit({ folder, pid: process.pid, ...swap, reopen });
    }
  };
}
