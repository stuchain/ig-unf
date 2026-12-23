import { create } from "zustand";
import { accountsInList, accountsToDo, LISTS, nextAccount, sortAccounts, type ListId, type SortOrder } from "../../shared/lists";
import type { Account, AccountChange, AppState, BrowserType, Decision, DownloadOffer, ExportPreview, ImportRecord, WorkbookPreview } from "../../shared/types";
import { api } from "../api";

/** What the review screen walks through: one of your lists, or the decisions still to carry out. */
export type Queue = ListId | "todo";
export type View = "lists" | "getExport" | "review";

interface Store {
  ready: boolean;
  busy: boolean;
  error?: string;
  notice?: string;

  accounts: Record<string, Account>;
  lastImport?: ImportRecord;
  browser: BrowserType;
  lastList?: string;
  undoLabel?: string;
  earlierWorkbook?: string;

  view: View;
  queue: Queue;
  /** Fixed when a queue is opened, so accounts keep their place while you decide. */
  queueNames: string[];
  sort: SortOrder;
  current: string | null;
  skipped: ReadonlySet<string>;
  /** A close friend or favourite you pressed Unfollow on once. */
  confirming: string | null;

  offer: DownloadOffer | null;
  exportPreview: ExportPreview | null;
  workbookPreview: WorkbookPreview | null;

  load(): Promise<void>;
  show(view: "lists" | "getExport"): void;
  dismissMessage(): void;
  openQueue(queue: Queue): void;
  setSort(sort: SortOrder): void;
  select(username: string): void;
  decide(decision: Decision): Promise<void>;
  finish(): Promise<void>;
  setDone(username: string, done: boolean): Promise<void>;
  skip(): void;
  undo(): Promise<void>;
  setBrowser(browser: BrowserType): Promise<void>;
  openProfile(): Promise<void>;
  getExport(): Promise<void>;
  checkDownloads(): Promise<void>;
  receiveDownload(offer: DownloadOffer): void;
  dismissOffer(): Promise<void>;
  pickExport(): Promise<void>;
  previewExport(path: string): Promise<void>;
  confirmImport(): Promise<void>;
  cancelPreview(): void;
  pickWorkbook(): Promise<void>;
  openEarlierWorkbook(): Promise<void>;
  chooseWorkbookColumn(column: number): Promise<void>;
  applyWorkbook(): Promise<void>;
  exportWorkbook(): Promise<void>;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export const useStore = create<Store>((set, get) => {
  /** Runs one action at a time and shows any error on screen, whichever view is open. */
  const run = async (work: () => Promise<void>): Promise<void> => {
    if (get().busy) return;
    set({ busy: true, error: undefined, notice: undefined });
    try { await work(); }
    catch (error) { set({ error: messageOf(error) }); }
    finally { set({ busy: false }); }
  };
  const applyState = (state: AppState) => set({
    accounts: Object.fromEntries(state.accounts.map((account) => [account.username, account])),
    lastImport: state.lastImport, browser: state.settings.browser, lastList: state.settings.lastList,
    undoLabel: state.undoLabel, earlierWorkbook: state.earlierWorkbook
  });
  const applyChange = ({ account, undoLabel }: AccountChange) =>
    set((s) => ({ accounts: { ...s.accounts, [account.username]: account }, undoLabel }));

  const isOpen = (username: string): boolean => {
    const { accounts, queue } = get();
    const account = accounts[username];
    if (!account) return false;
    return queue === "todo" ? accountsToDo([account]).length > 0 : !account.decision;
  };
  const moveTo = (username: string | null) => {
    if (username === get().current) return;
    set({ current: username, confirming: null });
    if (username && get().browser !== "embedded") void api.openProfile(username).catch((error) => set({ error: messageOf(error) }));
  };
  const advance = () => {
    const { queueNames, current, skipped } = get();
    const next = nextAccount(queueNames, current, isOpen, skipped);
    set({ skipped: next.skipped });
    moveTo(next.username);
  };

  return {
    ready: false, busy: false, accounts: {}, browser: "embedded", view: "lists", queue: "notFollowingBack", queueNames: [], sort: "oldest",
    current: null, skipped: new Set(), confirming: null, offer: null, exportPreview: null, workbookPreview: null,

    load: () => run(async () => { applyState(await api.getState()); set({ ready: true }); }),
    show: (view) => set({ view }),
    dismissMessage: () => set({ error: undefined, notice: undefined }),

    openQueue(queue) {
      const { accounts, lastImport, sort } = get();
      const all = Object.values(accounts);
      const members = queue === "todo" ? accountsToDo(all) : accountsInList(queue, all, lastImport);
      set({ view: "review", queue, queueNames: sortAccounts(members, sort).map((a) => a.username), current: null, skipped: new Set(), confirming: null });
      advance();
      if (queue !== "todo" && queue !== get().lastList) {
        set({ lastList: queue });
        void api.updateSettings({ lastList: queue }).catch((error) => set({ error: messageOf(error) }));
      }
    },
    setSort(sort) {
      const { accounts, queueNames } = get();
      set({ sort, queueNames: sortAccounts(queueNames.flatMap((name) => accounts[name] ?? []), sort).map((a) => a.username) });
    },
    select: (username) => moveTo(username),

    async decide(decision) {
      const { current, accounts, confirming, queue } = get();
      const account = current ? accounts[current] : undefined;
      if (!account) return;
      const isProtected = account.closeFriend || account.favorite;
      if (decision === "remove" && isProtected && account.decision !== "remove" && confirming !== account.username) {
        set({ confirming: account.username });
        return;
      }
      await run(async () => {
        applyChange(await api.decide(account.username, decision));
        set({ confirming: null });
        if (queue !== "todo" || decision === "keep") advance();
      });
    },
    async finish() {
      const { current } = get();
      if (!current || get().queue !== "todo") return;
      await run(async () => { applyChange(await api.setDone(current, true)); advance(); });
    },
    setDone: (username, done) => run(async () => applyChange(await api.setDone(username, done))),
    skip() {
      const { current, skipped, busy } = get();
      if (!current || busy) return;
      set({ skipped: new Set(skipped).add(current) });
      advance();
    },
    undo: () => run(async () => {
      if (!get().undoLabel) return;
      const change = await api.undo();
      applyChange(change);
      if (get().view === "review" && get().queueNames.includes(change.account.username)) moveTo(change.account.username);
    }),

    setBrowser: (browser) => run(async () => { set({ browser: (await api.updateSettings({ browser })).browser }); }),
    openProfile: () => run(async () => { const { current } = get(); if (current) await api.openProfile(current); }),
    getExport: () => run(async () => {
      set({ view: "getExport" });
      if (get().browser !== "embedded") await api.openExportPage();
    }),

    async checkDownloads() {
      if (get().busy || get().exportPreview) return;
      // Runs in the background, so a failed look at the folder is not worth interrupting for.
      const offer = await api.getDownloadOffer().catch(() => null);
      if (offer?.path !== get().offer?.path) set({ offer });
    },
    receiveDownload: (offer) => set({ offer }),
    dismissOffer: () => run(async () => {
      const { offer } = get();
      if (offer) await api.dismissDownload(offer.path);
      set({ offer: null });
    }),
    pickExport: () => run(async () => { const preview = await api.pickExport(); if (preview) set({ exportPreview: preview }); }),
    previewExport: (path) => run(async () => { set({ exportPreview: await api.previewExport(path) }); }),
    confirmImport: () => run(async () => {
      const preview = get().exportPreview;
      if (!preview) return;
      set({ exportPreview: null });
      applyState(await api.confirmImport(preview.id));
      const completed = get().lastImport?.changes?.completed.length;
      set({ offer: null, view: "lists", current: null, notice: completed ? `Lists updated. ${completed} finished ${completed === 1 ? "unfollow was" : "unfollows were"} ticked off.` : "Your lists are up to date." });
    }),
    cancelPreview: () => set({ exportPreview: null, workbookPreview: null }),

    pickWorkbook: () => run(async () => { const preview = await api.pickWorkbook(); if (preview) set({ workbookPreview: preview }); }),
    openEarlierWorkbook: () => run(async () => { set({ workbookPreview: await api.openEarlierWorkbook() }); }),
    chooseWorkbookColumn: (column) => run(async () => {
      const preview = get().workbookPreview;
      if (preview) set({ workbookPreview: await api.chooseWorkbookColumn(preview.id, column) });
    }),
    applyWorkbook: () => run(async () => {
      const preview = get().workbookPreview;
      if (!preview) return;
      set({ workbookPreview: null });
      applyState(await api.applyWorkbook(preview.id));
      set({ notice: `${preview.decisions - preview.alreadyDecided} decisions brought in from ${preview.fileName}.` });
    }),
    exportWorkbook: () => run(async () => { const file = await api.exportWorkbook(); if (file) set({ notice: `Saved to ${file}` }); })
  };
});

export const listTitle = (queue: Queue) => (queue === "todo" ? "To do on Instagram" : LISTS.find((list) => list.id === queue)!.title);
