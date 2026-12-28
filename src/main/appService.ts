import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Api } from "../shared/api";
import { EXPORT_PAGE_URL, followersUrl, isDeletedAccount, profileUrl } from "../shared/instagram";
import { importHistory } from "../shared/history";
import { applyExport, askLater, clearDecision, decide, exportWarnings, findAccount, markDone } from "../shared/library";
import { accountsToPickAgain, isWaiting, LISTS, openSuggestions, type ListId } from "../shared/lists";
import type { Account, AccountChange, AppState, BrowserType, ExportData, ExportPreview, LaterDays, Library, MotionLevel, ProfileCheck, Settings, Suggestion, Theme, UndoChange, UpdateState, WorkbookPreview } from "../shared/types";
import { openInBrowser } from "./browser";
import { writeClaudeExtension } from "./claudeExtension";
import { DownloadFinder } from "./downloads";
import { readDecisions, type WorkbookContent, type WorkbookRow } from "./excel/readDecisions";
import { writeWorkbook } from "./excel/writeWorkbook";
import { readExport } from "./export/readExport";
import { LibraryStore } from "./library/libraryStore";
import { readSuggestions, writeSuggestions } from "./library/suggestions";
import type { Updater } from "./updates/updater";

/** The parts that need Electron, so the rest can be tested without it. */
export interface Platform {
  dataFolder: string;
  downloadsFolder: string;
  suggestionsFile: string;
  /** The packed Claude connection (dist-mcp/server.js). */
  claudeServerFile: string;
  version: string;
  updater: Pick<Updater, "getState" | "check" | "restart" | "releasePage">;
  openFile(file: string): Promise<void>;
  pickFile(options: { title: string; name: string; extension: string }): Promise<string | null>;
  pickSavePath(defaultName: string): Promise<string | null>;
  checkInstagram(): Promise<ProfileCheck>;
  openDefaultBrowser(url: string): Promise<void>;
  setTheme(theme: Theme): void;
  takePicture(): Promise<Uint8Array | null>;
}

const BROWSERS: BrowserType[] = ["embedded", "default", "chrome", "brave", "firefox", "edge"];
const THEMES: Theme[] = ["system", "light", "dark"];
const MOTION_LEVELS: MotionLevel[] = ["little", "medium", "lots"];
const DECISION_LABELS = { keep: "Keep", remove: "Unfollow", mute: "Mute" } as const;
const LATER_DAYS: LaterDays[] = [30, 90];
const MAX_UNDO = 100;

export class AppService implements Api {
  private readonly store: LibraryStore;
  private readonly downloads: DownloadFinder;
  private readonly undoStack: { before: Account[]; label: string }[] = [];
  private saving: Promise<unknown> = Promise.resolve();
  private unsaved = 0;
  private pendingExport?: { id: string; data: ExportData };
  private pendingWorkbook?: { id: string; path: string; content: WorkbookContent };

  private constructor(private readonly platform: Platform, private library: Library) {
    this.store = new LibraryStore(platform.dataFolder);
    this.downloads = new DownloadFinder(platform.downloadsFolder);
  }

  static async start(platform: Platform): Promise<AppService> {
    const service = new AppService(platform, await new LibraryStore(platform.dataFolder).load());
    service.applyTheme();
    return service;
  }

  async getState(): Promise<AppState> {
    const { accounts, imports, settings } = this.library;
    return {
      accounts: Object.values(accounts), lastImport: imports[0], history: importHistory(this.library), settings, undoLabel: this.undoLabel,
      earlierWorkbook: await this.earlierWorkbookPath()
    };
  }

  // Importing an Instagram export: read and check first, change nothing until confirmed.

  async pickExport(): Promise<ExportPreview | null> {
    const file = await this.platform.pickFile({ title: "Choose your Instagram export", name: "Instagram export", extension: "zip" });
    return file ? this.previewExport(file) : null;
  }

  async previewExport(filePath: string): Promise<ExportPreview> {
    const data = await readExport(text(filePath));
    const followers = new Set(data.followers.map((entry) => entry.username));
    const id = randomUUID();
    this.pendingExport = { id, data };
    return {
      id, fileName: data.fileName, exportedAt: data.exportedAt,
      counts: {
        following: data.following.length, followers: data.followers.length, pending: data.pending?.length ?? 0,
        notFollowingBack: data.following.filter((entry) => !followers.has(entry.username) && !isDeletedAccount(entry.username)).length
      },
      changes: applyExport(this.library, data).imports[0].changes,
      warnings: exportWarnings(this.library, data)
    };
  }

  async confirmImport(id: string): Promise<AppState> {
    if (this.pendingExport?.id !== id) throw new Error("Choose the export again before importing it.");
    const { data } = this.pendingExport;
    this.pendingExport = undefined;
    await this.store.backup();
    await this.commit((library) => applyExport(library, data));
    // Undo would restore accounts as they were before the new lists.
    this.undoStack.length = 0;
    return this.getState();
  }

  getDownloadOffer() {
    const known = new Set([...this.library.imports.map((record) => record.fileName), ...this.library.dismissedDownloads]);
    return this.downloads.find((fileName) => known.has(fileName));
  }

  async dismissDownload(filePath: string): Promise<void> {
    const fileName = path.basename(text(filePath));
    await this.commit((library) => ({ ...library, dismissedDownloads: [...new Set([fileName, ...library.dismissedDownloads])].slice(0, 100) }));
  }

  // Decisions

  async decide(username: string, decision: keyof typeof DECISION_LABELS, removeFollower = false): Promise<AccountChange> {
    if (!Object.hasOwn(DECISION_LABELS, decision)) throw new Error("Unknown decision.");
    const both = decision === "remove" && removeFollower === true;
    return this.changeAccount(username, (account) => decide(account, decision, both), `${both ? "Unfollow and remove" : DECISION_LABELS[decision]} @${username}`);
  }

  async askLater(username: string, days: LaterDays): Promise<AccountChange> {
    if (!LATER_DAYS.includes(days)) throw new Error("Choose 30 or 90 days.");
    return this.changeAccount(username, (account) => {
      if (account.follower) throw new Error("They already follow you.");
      return askLater(account, days);
    }, `Later @${username}`);
  }

  async setDone(username: string, done: boolean): Promise<AccountChange> {
    return this.changeAccount(username, (account) => markDone(account, done === true), `${done ? "Done" : "Not done"} @${username}`);
  }

  async setUnavailable(username: string, unavailable: boolean): Promise<AccountChange> {
    return this.changeAccount(username, ({ unavailableSince, ...account }) =>
      (unavailable === true ? { ...account, unavailableSince: unavailableSince ?? new Date().toISOString() } : account),
      `${unavailable ? "Not available" : "Available"} @${username}`);
  }

  async pickAgain(list: ListId): Promise<AppState> {
    if (!LISTS.some(({ id }) => id === list)) throw new Error("Unknown list.");
    await this.commit((library) => {
      const people = accountsToPickAgain(list, Object.values(library.accounts), library.imports[0]);
      return people.length ? withAccounts(library, people.map(clearDecision)) : library;
    }, (previous) => this.rememberUndo(accountsToPickAgain(list, Object.values(previous.accounts), previous.imports[0]), "Pick again"));
    return this.getState();
  }

  async undo(): Promise<UndoChange> {
    const last = this.undoStack.pop();
    if (!last) throw new Error("There is nothing to undo.");
    try {
      await this.commit((library) => withAccounts(library, last.before));
    } catch (error) {
      this.undoStack.push(last);
      throw error;
    }
    return { accounts: last.before, undoLabel: this.undoLabel };
  }

  // Browser and settings

  async openProfile(username: string): Promise<void> {
    const { browser } = this.library.settings;
    await openInBrowser(browser, profileUrl(this.account(username).username), this.platform.openDefaultBrowser);
  }

  checkInstagram(): Promise<ProfileCheck> {
    return this.platform.checkInstagram();
  }

  takePicture(): Promise<Uint8Array | null> {
    return this.platform.takePicture();
  }

  async openFollowers(): Promise<void> {
    await openInBrowser(this.library.settings.browser, followersUrl(this.library.imports[0]?.owner), this.platform.openDefaultBrowser);
  }

  async openExportPage(): Promise<void> {
    await openInBrowser(this.library.settings.browser, EXPORT_PAGE_URL, this.platform.openDefaultBrowser);
  }

  async updateSettings(change: Partial<Settings>): Promise<Settings> {
    await this.commit((library) => {
      const settings = { ...library.settings };
      if (change.browser && BROWSERS.includes(change.browser)) settings.browser = change.browser;
      if (change.theme && THEMES.includes(change.theme)) settings.theme = change.theme;
      if (change.motion && MOTION_LEVELS.includes(change.motion)) settings.motion = change.motion;
      if (typeof change.lastList === "string") settings.lastList = change.lastList;
      return { ...library, settings };
    });
    if (change.theme) this.applyTheme();
    return this.library.settings;
  }

  private applyTheme(): void {
    const { theme } = this.library.settings;
    // The file can be edited by hand, and Electron refuses anything else.
    this.platform.setTheme(theme && THEMES.includes(theme) ? theme : "system");
  }

  // Excel

  async pickWorkbook(): Promise<WorkbookPreview | null> {
    const file = await this.platform.pickFile({ title: "Choose an Excel file with earlier decisions", name: "Excel", extension: "xlsx" });
    return file ? this.previewWorkbook(file) : null;
  }

  async openEarlierWorkbook(): Promise<WorkbookPreview> {
    const file = await this.earlierWorkbookPath();
    if (!file) throw new Error("The earlier workbook can no longer be found. Choose the Excel file yourself.");
    return this.previewWorkbook(file);
  }

  async chooseWorkbookColumn(id: string, column: number): Promise<WorkbookPreview> {
    if (this.pendingWorkbook?.id !== id) throw new Error("Choose the Excel file again.");
    return this.previewWorkbook(this.pendingWorkbook.path, column);
  }

  async applyWorkbook(id: string): Promise<AppState> {
    if (this.pendingWorkbook?.id !== id) throw new Error("Choose the Excel file again.");
    const { rows } = this.pendingWorkbook.content;
    this.pendingWorkbook = undefined;
    await this.store.backup();
    await this.commit((library) => applyDecisions(library, rows));
    this.undoStack.length = 0;
    return this.getState();
  }

  async exportWorkbook(): Promise<string | null> {
    const file = await this.platform.pickSavePath(`instagram-decisions-${new Date().toISOString().slice(0, 10)}.xlsx`);
    if (file) await writeWorkbook(file, Object.values(this.library.accounts));
    return file;
  }

  // Claude

  async getSuggestions(): Promise<Suggestion[]> {
    return openSuggestions(await readSuggestions(this.platform.suggestionsFile), this.library.accounts);
  }

  async clearSuggestions(): Promise<void> {
    await writeSuggestions(this.platform.suggestionsFile, []);
  }

  async connectClaude(): Promise<string> {
    const { claudeServerFile, dataFolder, suggestionsFile, version } = this.platform;
    const target = path.join(path.dirname(suggestionsFile), "ig-unf.mcpb");
    await writeClaudeExtension(target, { serverFile: claudeServerFile, dataFolder, suggestionsFile, version });
    await this.platform.openFile(target);
    return target;
  }

  /** A decision made just before closing the app must still reach the disk. */
  get isSaving(): boolean {
    return this.unsaved > 0;
  }

  async whenSaved(): Promise<void> {
    while (this.isSaving) await this.saving;
  }

  // New versions

  async getUpdate(): Promise<UpdateState> {
    return this.platform.updater.getState();
  }

  async checkForUpdate(): Promise<void> {
    // The window follows a download through its own messages, so don't make it wait.
    void this.platform.updater.check();
  }

  async restartToUpdate(): Promise<void> {
    this.platform.updater.restart();
  }

  async openReleasePage(): Promise<void> {
    await this.platform.openDefaultBrowser(this.platform.updater.releasePage);
  }

  private async previewWorkbook(filePath: string, column?: number): Promise<WorkbookPreview> {
    const content = await readDecisions(filePath, column);
    const id = randomUUID();
    this.pendingWorkbook = { id, path: filePath, content };
    const decided = content.rows.filter((row) => row.decision);
    return {
      id, fileName: content.fileName, columns: content.columns, column: content.column, warnings: content.warnings,
      sample: content.rows.slice(0, 5).map(({ username, decision, done }) => ({ username, decision, done })),
      accounts: content.rows.length,
      decisions: decided.length,
      alreadyDecided: decided.filter((row) => isSettled(findAccount(this.library, row.username))).length
    };
  }

  /** Version 0.1 remembered its workbook in last-session.json. */
  private async earlierWorkbookPath(): Promise<string | undefined> {
    if (Object.values(this.library.accounts).some((account) => account.decision)) return undefined;
    try {
      const session = JSON.parse(await fs.readFile(path.join(this.platform.dataFolder, "last-session.json"), "utf8")) as { xlsxPath?: unknown };
      if (typeof session.xlsxPath !== "string") return undefined;
      await fs.access(session.xlsxPath);
      return session.xlsxPath;
    } catch {
      return undefined;
    }
  }

  private get undoLabel(): string | undefined {
    return this.undoStack.at(-1)?.label;
  }

  private account(username: string): Account {
    const account = findAccount(this.library, username);
    if (!account) throw new Error("This account is no longer in your lists.");
    return account;
  }

  private async changeAccount(username: string, change: (account: Account) => Account, label: string): Promise<AccountChange> {
    await this.commit((library) => {
      const before = this.account(username);
      const after = change(before);
      return after === before ? library : withAccounts(library, [after]);
    }, (previous) => this.rememberUndo([previous.accounts[username]], label));
    return { account: this.account(username), undoLabel: this.undoLabel };
  }

  private rememberUndo(before: Account[], label: string): void {
    this.undoStack.push({ before, label });
    if (this.undoStack.length > MAX_UNDO) this.undoStack.shift();
  }

  /**
   * Changes run one after another, each starting from the result of the one before. Memory only
   * changes once the file is saved, so the screen never shows a decision that was lost.
   */
  private commit(change: (library: Library) => Library, onSaved?: (previous: Library) => void): Promise<void> {
    this.unsaved++;
    const work = this.saving.then(async () => {
      const previous = this.library;
      const next = change(previous);
      if (next === previous) return;
      await this.store.save(next);
      this.library = next;
      onSaved?.(previous);
    });
    this.saving = work.catch(() => undefined).finally(() => { this.unsaved--; });
    return work;
  }
}

/** You already made a choice in the app, and an Excel file doesn't overrule it. */
const isSettled = (account?: Account) => Boolean(account && (account.decision || isWaiting(account)));

/** Accounts that are not in your lists yet keep their decision until an export includes them. */
function applyDecisions(library: Library, rows: WorkbookRow[]): Library {
  const now = new Date().toISOString();
  const accounts = { ...library.accounts };
  for (const row of rows) {
    if (!row.decision && !row.note) continue;
    const account = findAccount(library, row.username) ?? { username: row.username, following: false, follower: false, pending: false };
    accounts[row.username] = {
      ...account,
      note: account.note ?? row.note,
      ...(row.decision && !isSettled(account) ? { decision: row.decision, decidedAt: now, done: row.done, askAgainAt: undefined } : {})
    };
  }
  return { ...library, accounts };
}

function withAccounts(library: Library, changed: Account[]): Library {
  return { ...library, accounts: { ...library.accounts, ...Object.fromEntries(changed.map((account) => [account.username, account])) } };
}

function text(value: unknown): string {
  if (typeof value !== "string" || !value) throw new Error("No file was chosen.");
  return value;
}
