import fs from "node:fs/promises";
import path from "node:path";
import type { UpdateState } from "../../shared/types";

const FIRST_CHECK_MS = 10_000;
const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;
const CHECK_TIMEOUT_MS = 15_000;
const REPOSITORY = "stuchain/ig-unf";
const VERSION = /^\d+\.\d+\.\d+$/;

/** How one kind of computer downloads and installs a version. */
export interface Installer {
  /** Downloads and checks the version. False when this copy of the app can't be replaced. */
  prepare(version: string, releaseUrl: string, onProgress: (percent: number) => void): Promise<boolean>;
  /** Called while the app closes. Installs what was prepared, and opens the app again if asked. */
  install(reopen: boolean): Promise<void>;
}

/**
 * Finds, downloads and installs new versions, with the same steps as CuePoint: look shortly after the start
 * and every 4 hours, download in the background, and install on "Restart now" or when the app is closed.
 */
export class Updater {
  private state: UpdateState;
  private checking?: Promise<void>;
  private reopen = false;
  private installing = false;

  constructor(private readonly options: {
    version: string;
    /** Keeps the note about a started install, so a failed one can be reported at the next start. */
    folder: string;
    /** Undefined when this copy never updates, such as one started from the source code. */
    installer?: Installer;
    fetch: (url: string, init?: RequestInit) => Promise<Response>;
    onChange: (state: UpdateState) => void;
    quit: () => void;
  }) {
    this.state = { status: options.installer ? "idle" : "off", currentVersion: options.version };
  }

  getState(): UpdateState {
    return this.state;
  }

  async start(): Promise<void> {
    if (!this.options.installer) return;
    await fs.rm(path.join(this.options.folder, "download"), { recursive: true, force: true }).catch(() => undefined);
    await this.reportFailedInstall();
    setTimeout(() => void this.check(), FIRST_CHECK_MS);
    setInterval(() => void this.check(), CHECK_EVERY_MS);
  }

  /** Resolves when the check and any download are finished. A check that is already running is joined. */
  check(): Promise<void> {
    if (!this.options.installer) return Promise.resolve();
    this.checking ??= this.findAndDownload(this.options.installer).finally(() => { this.checking = undefined; });
    return this.checking;
  }

  restart(): void {
    if (this.state.status !== "ready") throw new Error("There is no new version to install yet.");
    this.reopen = true;
    this.options.quit();
  }

  /** True when closing the app now should install a new version. */
  get isReady(): boolean {
    return this.state.status === "ready" && !this.installing;
  }

  /** The last step before the app closes. */
  async installAtQuit(): Promise<void> {
    if (!this.isReady || !this.options.installer) return;
    this.installing = true;
    await fs.mkdir(this.options.folder, { recursive: true });
    await fs.writeFile(this.noteFile, this.state.version!, "utf8");
    await this.options.installer.install(this.reopen);
  }

  get releasePage(): string {
    return `https://github.com/${REPOSITORY}/releases/${this.state.version ? `tag/v${this.state.version}` : "latest"}`;
  }

  private get noteFile(): string {
    return path.join(this.options.folder, "installing.txt");
  }

  private async findAndDownload(installer: Installer): Promise<void> {
    const ready = this.state.status === "ready" || this.state.status === "manual" ? this.state : undefined;
    if (!ready) this.set({ status: "checking" });
    let release: { version: string; notes: string } | undefined;
    try {
      release = await this.latestRelease();
    } catch {
      // Being offline is no reason to interrupt. The next check tries again.
      if (!ready) this.set({ status: "failed", problem: "check" });
      return;
    }
    if (!release || !isNewer(release.version, ready?.version ?? this.options.version)) {
      if (!ready) this.set({ status: "up-to-date" });
      return;
    }
    const found = { version: release.version, notes: release.notes };
    this.set({ status: "downloading", ...found, progress: 0 });
    try {
      const prepared = await installer.prepare(release.version, `https://github.com/${REPOSITORY}/releases/download/v${release.version}`,
        (progress) => { if (progress !== this.state.progress) this.set({ status: "downloading", ...found, progress }); });
      this.set({ status: prepared ? "ready" : "manual", ...found });
    } catch (error) {
      console.error("Update failed:", error);
      this.set({ status: "failed", problem: "download", ...found });
    }
  }

  /** GitHub's "latest" leaves out drafts and test versions. */
  private async latestRelease(): Promise<{ version: string; notes: string } | undefined> {
    const response = await this.options.fetch(`https://api.github.com/repos/${REPOSITORY}/releases/latest`,
      { headers: { accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) });
    if (response.status === 404) return undefined;
    if (!response.ok) throw new Error(`GitHub answered ${response.status}.`);
    const { tag_name: tag, body } = await response.json() as { tag_name?: unknown; body?: unknown };
    const version = typeof tag === "string" ? tag.replace(/^v/, "") : "";
    if (!VERSION.test(version)) throw new Error("The release has no usable version.");
    return { version, notes: typeof body === "string" ? body.slice(0, 5000) : "" };
  }

  private async reportFailedInstall(): Promise<void> {
    const version = await fs.readFile(this.noteFile, "utf8").catch(() => "");
    await fs.rm(this.noteFile, { force: true });
    if (VERSION.test(version) && isNewer(version, this.options.version)) this.set({ status: "failed", problem: "install", version });
  }

  private set(change: Omit<UpdateState, "currentVersion">): void {
    this.state = { currentVersion: this.options.version, ...change };
    this.options.onChange(this.state);
  }
}

export function isNewer(version: string, than: string): boolean {
  const [a, b] = [version, than].map((text) => text.split(".").map(Number));
  const difference = a.map((part, i) => part - b[i]).find((part) => part !== 0);
  return difference !== undefined && difference > 0;
}
