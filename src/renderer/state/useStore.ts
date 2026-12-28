import { create } from "zustand";
import { accountsInList, accountsToAskAgain, accountsToDo, isUndecided, isUnavailable, LISTS, nextAccount, openSuggestions, sortAccounts, type ListId, type SortOrder } from "../../shared/lists";
import type { Account, AccountChange, AppState, BrowserType, Decision, DownloadOffer, ExportPreview, HistoryEntry, ImportRecord, LaterDays, MotionLevel, Suggestion, Theme, UpdateState, WorkbookPreview } from "../../shared/types";
import { api } from "../api";
import { bringBack, letGo, takePicture } from "../genie";
import { spreadFrom } from "../motion";

/** What the review screen walks through: one of your lists, the decisions still to carry out, or people you put off until now. */
export type Queue = ListId | "todo" | "suggested" | "askAgain";
/** After this many unavailable profiles in a row, the app checks that Instagram isn't limiting you before it goes on. */
const UNAVAILABLE_BEFORE_CHECK = 3;
const COLOURS_MS = 60;

export type View = "lists" | "getExport" | "history" | "review";

interface Store {
  ready: boolean;
  busy: boolean;
  error?: string;
  notice?: string;

  accounts: Record<string, Account>;
  lastImport?: ImportRecord;
  history: HistoryEntry[];
  browser: BrowserType;
  theme: Theme;
  motion: MotionLevel;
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
  /** You pressed Ask later and have not chosen for how long. */
  choosingDays: boolean;

  /** The Instagram side shows your own followers instead of the current profile. */
  showingFollowers: boolean;

  /** Unavailable profiles the app has moved past by itself since you last did something, or since the last check. */
  unavailableInRow: number;
  /** Accounts you said do open, so the app doesn't mark them again until it is restarted. */
  trusted: ReadonlySet<string>;

  update: UpdateState | null;
  suggestions: Suggestion[];
  offer: DownloadOffer | null;
  exportPreview: ExportPreview | null;
  workbookPreview: WorkbookPreview | null;

  load(): Promise<void>;
  show(view: Exclude<View, "review">): void;
  dismissMessage(): void;
  openQueue(queue: Queue): void;
  setSort(sort: SortOrder): void;
  select(username: string): void;
  decide(decision: Decision, removeFollower?: boolean): Promise<void>;
  chooseDays(choosing: boolean): void;
  askLater(days: LaterDays): Promise<void>;
  openFollowers(): Promise<void>;
  showProfile(): void;
  finish(): Promise<void>;
  setDone(username: string, done: boolean): Promise<void>;
  skip(): Promise<void>;
  setUnavailable(unavailable: boolean): Promise<void>;
  profileUnavailable(username: string): Promise<void>;
  pickAgain(list: ListId): Promise<void>;
  undo(): Promise<void>;
  setBrowser(browser: BrowserType): Promise<void>;
  setTheme(theme: Theme, from: Element | null): Promise<void>;
  setMotion(motion: MotionLevel): void;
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
  showUpdate(state: UpdateState): void;
  checkForUpdate(): Promise<void>;
  restartToUpdate(): Promise<void>;
  openReleasePage(): Promise<void>;
  loadSuggestions(): Promise<void>;
  acceptSuggestion(): Promise<void>;
  clearSuggestions(): Promise<void>;
  connectClaude(): Promise<void>;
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
  const applyMotion = (motion: MotionLevel) => { document.documentElement.dataset.motion = motion; set({ motion }); };
  const applyState = (state: AppState) => set({
    accounts: Object.fromEntries(state.accounts.map((account) => [account.username, account])),
    lastImport: state.lastImport, history: state.history, browser: state.settings.browser, theme: state.settings.theme ?? "system", lastList: state.settings.lastList,
    undoLabel: state.undoLabel, earlierWorkbook: state.earlierWorkbook
  });
  const applyChange = ({ account, undoLabel }: AccountChange) =>
    set((s) => ({ accounts: { ...s.accounts, [account.username]: account }, undoLabel }));

  const isOpen = (username: string): boolean => {
    const { accounts, queue } = get();
    const account = accounts[username];
    if (!account) return false;
    if (queue === "unavailable") return isUnavailable(account);
    if (isUnavailable(account)) return false;
    if (queue === "suggested") return openSuggestions(get().suggestions, { [username]: account }).some((s) => s.username === username);
    return queue === "todo" ? accountsToDo([account]).length > 0 : isUndecided(account);
  };
  const moveTo = (username: string | null) => {
    if (username === get().current) return;
    letGo();
    set({ current: username, confirming: null, choosingDays: false, showingFollowers: false });
    if (username && get().browser !== "embedded") void api.openProfile(username).catch((error) => set({ error: messageOf(error) }));
  };
  const advance = () => {
    const { queueNames, current, skipped } = get();
    const next = nextAccount(queueNames, current, isOpen, skipped);
    set({ skipped: next.skipped });
    moveTo(next.username);
  };

  return {
    ready: false, busy: false, accounts: {}, history: [], browser: "embedded", theme: "system", motion: "medium", view: "lists", queue: "notFollowingBack", queueNames: [], sort: "oldest",
    current: null, skipped: new Set(), confirming: null, choosingDays: false, showingFollowers: false, unavailableInRow: 0, trusted: new Set(), update: null, suggestions: [], offer: null, exportPreview: null, workbookPreview: null,

    load: () => run(async () => {
      const state = await api.getState();
      applyMotion(state.settings.motion ?? "medium");
      applyState(state);
      set({ ready: true, update: await api.getUpdate() });
    }),
    show: (view) => set({ view }),
    dismissMessage: () => set({ error: undefined, notice: undefined }),

    openQueue(queue) {
      const { accounts, lastImport, sort } = get();
      const all = Object.values(accounts);
      const members = queue === "todo" ? accountsToDo(all)
        : queue === "suggested" ? openSuggestions(get().suggestions, accounts).map((s) => accounts[s.username])
        : queue === "askAgain" ? accountsToAskAgain(all)
        : accountsInList(queue, all, lastImport);
      set({ view: "review", queue, queueNames: sortAccounts(members, sort).map((a) => a.username), current: null, skipped: new Set(), confirming: null, choosingDays: false, unavailableInRow: 0 });
      advance();
      if (queue !== "todo" && queue !== "suggested" && queue !== "askAgain" && queue !== get().lastList) {
        set({ lastList: queue });
        void api.updateSettings({ lastList: queue }).catch((error) => set({ error: messageOf(error) }));
      }
    },
    setSort(sort) {
      const { accounts, queueNames } = get();
      set({ sort, queueNames: sortAccounts(queueNames.flatMap((name) => accounts[name] ?? []), sort).map((a) => a.username) });
    },
    select: (username) => moveTo(username),

    async decide(decision, removeFollower = false) {
      const { current, accounts, confirming, queue } = get();
      const account = current ? accounts[current] : undefined;
      // Someone who doesn't follow you can't be removed as a follower.
      if (!account || (removeFollower && !account.follower)) return;
      const isProtected = account.closeFriend || account.favorite;
      if (decision === "remove" && isProtected && account.decision !== "remove" && confirming !== account.username) {
        set({ confirming: account.username });
        return;
      }
      await run(async () => {
        const movesOn = queue !== "todo" || decision === "keep";
        const picture = movesOn ? takePicture(account.username) : null;
        applyChange(await api.decide(account.username, decision, removeFollower));
        set({ confirming: null, unavailableInRow: 0 });
        if (!picture) return;
        (await picture)(decision === "keep" ? "K" : decision === "mute" ? "M" : removeFollower ? "F" : "R");
        advance();
      });
    },
    chooseDays(choosing) {
      const { current, accounts, queue } = get();
      // Only about people in your lists who don't follow you: that is what can change in the meantime.
      const applies = queue !== "todo" && queue !== "unavailable" && current && !accounts[current]?.follower;
      set({ choosingDays: Boolean(choosing && applies), confirming: null });
    },
    askLater: (days) => run(async () => {
      const { current } = get();
      if (!current) return;
      const picture = takePicture(current);
      applyChange(await api.askLater(current, days));
      set({ choosingDays: false, unavailableInRow: 0 });
      (await picture)("L");
      advance();
    }),
    async finish() {
      const { current } = get();
      if (!current || get().queue !== "todo") return;
      await run(async () => {
        const picture = takePicture(current);
        applyChange(await api.setDone(current, true));
        (await picture)("D");
        advance();
      });
    },
    setDone: (username, done) => run(async () => applyChange(await api.setDone(username, done))),
    async skip() {
      const { current, skipped, busy } = get();
      if (!current || busy) return;
      set({ busy: true });
      (await takePicture(current))("S");
      set({ busy: false, skipped: new Set(skipped).add(current), unavailableInRow: 0 });
      advance();
    },
    setUnavailable: (unavailable) => run(async () => {
      const { current, trusted } = get();
      if (!current) return;
      const picture = takePicture(current);
      applyChange(await api.setUnavailable(current, unavailable));
      const next = new Set(trusted);
      if (unavailable) next.delete(current); else next.add(current);
      set({ trusted: next, unavailableInRow: 0 });
      (await picture)("X");
      advance();
    }),
    async profileUnavailable(username) {
      const applies = () => {
        const { view, queue, current, accounts, trusted, busy } = get();
        const account = accounts[username];
        return !busy && view === "review" && queue !== "unavailable" && current === username && account && !isUnavailable(account) && !trusted.has(username);
      };
      if (!applies()) return;
      if (get().unavailableInRow >= UNAVAILABLE_BEFORE_CHECK) {
        const checking = "Several profiles in a row are not available. Checking that Instagram still shows other profiles…";
        set({ notice: checking });
        // You can go on in the meantime, so what is on screen may have changed when the answer comes.
        const result = await api.checkInstagram().catch(() => "unknown" as const);
        if (get().notice === checking) set({ notice: undefined });
        if (!applies()) return;
        if (result !== "shown") {
          set({ error: result === "notShown"
            ? `Instagram isn't showing any profiles right now, so it may be limiting you. Wait a while before you go on. The last ${UNAVAILABLE_BEFORE_CHECK} profiles may still exist: Undo brings them back.`
            : "Several profiles in a row are not available, and the app couldn't check if Instagram is limiting you. Open one in your browser to check; if it is really gone, press Not available." });
          return;
        }
        set({ unavailableInRow: 0 });
      }
      await run(async () => {
        const picture = takePicture(username);
        applyChange(await api.setUnavailable(username, true));
        set({ unavailableInRow: get().unavailableInRow + 1, notice: `@${username} is not available on Instagram, so it was moved to “Profile not available”.` });
        (await picture)("X");
        advance();
      });
    },
    pickAgain: (list) => run(async () => {
      applyState(await api.pickAgain(list));
      get().openQueue(list);
    }),
    undo: () => run(async () => {
      if (!get().undoLabel) return;
      const wasUnavailable = (account?: Account) => Boolean(account?.unavailableSince);
      const before = get().accounts;
      set({ choosingDays: false });
      const change = await api.undo();
      const [first] = change.accounts;
      const { username } = first;
      if (wasUnavailable(before[username]) && !wasUnavailable(first)) set((s) => ({ trusted: new Set(s.trusted).add(username) }));
      set((s) => ({ accounts: { ...s.accounts, ...Object.fromEntries(change.accounts.map((account) => [account.username, account])) }, undoLabel: change.undoLabel }));
      if (change.accounts.length > 1) {
        // Everyone has their earlier decision back, so there may be nothing left to choose here.
        const { view, current } = get();
        if (view === "review" && current && !isOpen(current)) advance();
        return;
      }
      if (get().view === "review" && get().queueNames.includes(username) && get().current !== username) { moveTo(username); bringBack(username); }
    }),

    setBrowser: (browser) => run(async () => { set({ browser: (await api.updateSettings({ browser })).browser }); }),
    setTheme: (theme, from) => run(() => spreadFrom(from, async () => {
      set({ theme: (await api.updateSettings({ theme })).theme ?? "system" });
      // The new colours reach the page a moment after the setting is saved.
      await new Promise((resolve) => { setTimeout(resolve, COLOURS_MS); });
    })),
    setMotion(motion) {
      applyMotion(motion);
      void api.updateSettings({ motion }).catch((error) => set({ error: messageOf(error) }));
    },
    openProfile: () => run(async () => { const { current } = get(); if (current) await api.openProfile(current); }),
    openFollowers: () => run(async () => {
      const { current, browser } = get();
      if (!current) return;
      // Ready to paste into the search box of the followers list. Opening the list matters more than the copy.
      await navigator.clipboard.writeText(current).catch(() => undefined);
      if (browser === "embedded") set({ showingFollowers: true }); else await api.openFollowers();
    }),
    showProfile: () => set({ showingFollowers: false }),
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
    exportWorkbook: () => run(async () => { const file = await api.exportWorkbook(); if (file) set({ notice: `Saved to ${file}` }); }),

    showUpdate: (update) => set({ update }),
    checkForUpdate: () => run(() => api.checkForUpdate()),
    restartToUpdate: () => run(() => api.restartToUpdate()),
    openReleasePage: () => run(() => api.openReleasePage()),

    async loadSuggestions() {
      // Runs in the background, like looking for downloads.
      const suggestions = await api.getSuggestions().catch(() => null);
      if (suggestions && JSON.stringify(suggestions) !== JSON.stringify(get().suggestions)) set({ suggestions });
    },
    async acceptSuggestion() {
      const { current, suggestions, accounts } = get();
      const suggestion = openSuggestions(suggestions, accounts).find((s) => s.username === current);
      if (suggestion) await get().decide(suggestion.decision);
    },
    clearSuggestions: () => run(async () => { await api.clearSuggestions(); set({ suggestions: [] }); }),
    connectClaude: () => run(async () => {
      const file = await api.connectClaude();
      set({ notice: `Claude should now ask you to install ig-unf. If it doesn't, open the Claude app and drag this file into its window: ${file}` });
    })
  };
});

export const listTitle = (queue: Queue) => (queue === "todo" ? "To do on Instagram" : queue === "suggested" ? "Suggested by Claude" : queue === "askAgain" ? "Time to decide" : LISTS.find((list) => list.id === queue)!.title);
