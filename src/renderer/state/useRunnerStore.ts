import { create } from "zustand";
import type { BrowserType, ExportComparison, FollowerRow, ProgressSummary, RunnerSession, SessionPayload, WorkbookSelection, XlsxPreview } from "../../shared/types";
import type { IgUnfAPI } from "../vite-env";

interface RunnerStore {
  browser: BrowserType;
  xlsxPath: string;
  sheetName: string;
  headers: string[];
  usernameColIndex: number;
  warnings: string[];
  fileWarning: string | undefined;
  lastError: string | undefined;
  session: RunnerSession | null;
  progress: ProgressSummary;
  loading: boolean;
  previewRows: FollowerRow[];
  previousPreview: XlsxPreview | null;
  comparison: ExportComparison | null;
  backupPath: string | undefined;
  importNotice: string | undefined;
  undoLabel: string | undefined;
  setBrowser: (browser: BrowserType) => void;
  setUsernameColIndex: (index: number) => Promise<void>;
  setPreviousColumn: (index: number) => Promise<void>;
  pickXlsx: () => Promise<void>;
  pickPrevious: () => Promise<void>;
  carryDecisions: () => Promise<void>;
  createSession: () => Promise<boolean>;
  run: () => Promise<void>;
  decision: (kind: "keep" | "remove" | "mute") => Promise<void>;
  selectAccount: (index: number) => Promise<void>;
  setDone: (index: number, done: boolean) => Promise<void>;
  undo: () => Promise<void>;
  skip: () => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  stop: () => Promise<void>;
  hydrate: () => Promise<void>;
  exportHistory: () => Promise<void>;
}

const emptyProgress: ProgressSummary = { total: 0, decided: 0, keep: 0, remove: 0, mute: 0, prior: 0, pending: 0, percent: 0 };
const errMessage = (error: unknown) => error instanceof Error ? error.message : String(error);
function ipc(): IgUnfAPI {
  if (!window.igUnfAPI) throw new Error("Open the desktop app with npm run dev to select an Excel file.");
  return window.igUnfAPI;
}
function selection(preview: Pick<XlsxPreview, "xlsxPath" | "sheetName" | "usernameColIndex">): WorkbookSelection {
  return { xlsxPath: preview.xlsxPath, sheetName: preview.sheetName, usernameColIndex: preview.usernameColIndex ?? 0 };
}
function previewState(preview: XlsxPreview): Partial<RunnerStore> {
  const inferred = preview.headers.findIndex((h) => /^(username|user|handle|instagramusername)$/i.test(h.replace(/[\s_-]+/g, "")));
  return { xlsxPath: preview.xlsxPath, sheetName: preview.sheetName, headers: preview.headers, warnings: preview.warnings,
    usernameColIndex: preview.usernameColIndex ?? Math.max(0, inferred), previewRows: preview.rows ?? [], backupPath: preview.backupPath };
}
function payloadState(payload: SessionPayload): Partial<RunnerStore> {
  return { session: payload.session, progress: payload.progress, fileWarning: payload.fileWarning, lastError: undefined,
    undoLabel: payload.undoLabel, ...(payload.session ? { browser: payload.session.browser, backupPath: payload.session.backupPath } : {}) };
}

export const useRunnerStore = create<RunnerStore>((set, get) => {
  const perform = async (work: (bridge: IgUnfAPI) => Promise<void>) => {
    if (get().loading) return;
    set({ loading: true, lastError: undefined });
    try { await work(ipc()); }
    catch (error) { set({ lastError: errMessage(error) }); }
    finally { set({ loading: false }); }
  };
  const sessionAction = (work: (bridge: IgUnfAPI) => Promise<SessionPayload>) => perform(async (bridge) => set(payloadState(await work(bridge))));
  const compare = async (bridge: IgUnfAPI, previous: XlsxPreview) => {
    set({ comparison: null });
    const result = await bridge.compareExports(selection(previous), selection(get()));
    set({ comparison: result });
  };
  return {
    browser: "embedded", xlsxPath: "", sheetName: "", headers: [], usernameColIndex: 0, warnings: [],
    fileWarning: undefined, lastError: undefined, session: null, progress: emptyProgress, loading: false,
    previewRows: [], previousPreview: null, comparison: null, backupPath: undefined, importNotice: undefined, undoLabel: undefined,
    setBrowser: (browser) => {
      if (get().loading) return;
      if (!get().session) { set({ browser }); return; }
      void sessionAction((bridge) => bridge.setSessionBrowser(browser));
    },
    setUsernameColIndex: (index) => perform(async (bridge) => {
      const preview = await bridge.previewWorkbook({ ...selection(get()), usernameColIndex: index });
      set({ ...previewState(preview), comparison: null, importNotice: undefined });
      const previous = get().previousPreview;
      if (previous) await compare(bridge, previous);
    }),
    setPreviousColumn: (index) => perform(async (bridge) => {
      const previous = get().previousPreview;
      if (!previous) return;
      set({ comparison: null });
      const preview = await bridge.previewWorkbook({ ...selection(previous), usernameColIndex: index });
      set({ previousPreview: preview });
      await compare(bridge, preview);
    }),
    pickXlsx: () => perform(async (bridge) => {
      if (get().session) throw new Error("Stop the active run before selecting another workbook.");
      const preview = await bridge.pickXlsx();
      if (preview) set({ ...previewState(preview), previousPreview: null, comparison: null, importNotice: undefined });
    }),
    pickPrevious: () => perform(async (bridge) => {
      const previous = await bridge.pickXlsx();
      if (!previous) return;
      set({ previousPreview: previous, comparison: null, importNotice: undefined });
      await compare(bridge, previous);
    }),
    carryDecisions: () => perform(async (bridge) => {
      const count = get().comparison?.carryCount ?? 0;
      const preview = await bridge.carryDecisions();
      set({ ...previewState(preview), comparison: null, importNotice: `Carried ${count} decisions. Completion is unchecked for review.` });
      const previous = get().previousPreview;
      if (previous) await compare(bridge, previous);
    }),
    createSession: async () => {
      let created = false;
      await perform(async (bridge) => {
        const { xlsxPath, sheetName, usernameColIndex, browser } = get();
        if (!xlsxPath || !sheetName) return;
        const result = await bridge.createSession(xlsxPath, sheetName, usernameColIndex, browser);
        set({ ...payloadState(result), warnings: result.warnings });
        created = true;
      });
      return created;
    },
    run: () => sessionAction((bridge) => bridge.run()),
    decision: (kind) => sessionAction((bridge) => bridge.decision(kind)),
    selectAccount: (index) => sessionAction((bridge) => bridge.selectAccount(index)),
    setDone: (index, done) => sessionAction((bridge) => bridge.setDone(index, done)),
    undo: () => sessionAction((bridge) => bridge.undo()),
    skip: () => sessionAction((bridge) => bridge.skip()),
    pause: () => sessionAction((bridge) => bridge.pause()),
    resume: () => sessionAction((bridge) => bridge.resume()),
    stop: () => perform(async (bridge) => {
      const payload = await bridge.stop();
      set(payloadState(payload));
      if (get().xlsxPath) set({ ...previewState(await bridge.previewWorkbook(selection(get()))), comparison: null });
    }),
    hydrate: () => perform(async (bridge) => {
      const payload = await bridge.getSession();
      set(payloadState(payload));
      if (payload.session) {
        const s = payload.session;
        set({ xlsxPath: s.xlsxPath, sheetName: s.sheetName, usernameColIndex: s.usernameColIndex });
        const preview = await bridge.previewWorkbook(selection(s));
        set({ ...previewState(preview), backupPath: s.backupPath });
      }
    }),
    exportHistory: () => perform(async (bridge) => { await bridge.exportHistory(); })
  };
});
