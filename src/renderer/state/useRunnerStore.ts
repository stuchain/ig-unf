import { create } from "zustand";
import type { BrowserType, ProgressSummary, RunnerSession, SessionPayload } from "../../shared/types";

interface RunnerStore {
  browser: BrowserType;
  xlsxPath: string;
  sheetName: string;
  headers: string[];
  usernameColIndex: number;
  warnings: string[];
  fileWarning: string | undefined;
  session: RunnerSession | null;
  progress: ProgressSummary;
  loading: boolean;
  setBrowser: (browser: BrowserType) => void;
  setUsernameColIndex: (index: number) => void;
  pickXlsx: () => Promise<void>;
  createSession: () => Promise<void>;
  run: () => Promise<void>;
  decision: (kind: "keep" | "remove" | "mute") => Promise<void>;
  skip: () => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  stop: () => Promise<void>;
  hydrate: () => Promise<void>;
  exportHistory: () => Promise<void>;
}

const emptyProgress: ProgressSummary = { total: 0, decided: 0, keep: 0, remove: 0, mute: 0, prior: 0, pending: 0, percent: 0 };

function ipc(): Window["igUnfAPI"] | null {
  return typeof window !== "undefined" && window.igUnfAPI ? window.igUnfAPI : null;
}

function applyPayload(set: (partial: Partial<RunnerStore>) => void, payload: SessionPayload): void {
  set({
    session: payload.session,
    progress: payload.progress,
    fileWarning: payload.fileWarning,
    ...(payload.session?.browser ? { browser: payload.session.browser } : {})
  });
}

export const useRunnerStore = create<RunnerStore>((set, get) => ({
  browser: "embedded",
  xlsxPath: "",
  sheetName: "",
  headers: [],
  usernameColIndex: 0,
  warnings: [],
  fileWarning: undefined,
  session: null,
  progress: emptyProgress,
  loading: false,
  setBrowser: (browser) => {
    set({ browser });
    const activeSession = get().session;
    if (!activeSession) return;
    set({ loading: true });
    void (async () => {
      try {
        const bridge = ipc();
        if (!bridge) return;
        const payload = await bridge.setSessionBrowser(browser);
        applyPayload(set, payload);
      } finally {
        set({ loading: false });
      }
    })();
  },
  setUsernameColIndex: (usernameColIndex) => set({ usernameColIndex }),
  pickXlsx: async () => {
    const bridge = ipc();
    if (!bridge) return;
    const preview = await bridge.pickXlsx();
    if (!preview) return;
    set({
      xlsxPath: preview.xlsxPath,
      sheetName: preview.sheetName,
      headers: preview.headers,
      warnings: preview.warnings,
      usernameColIndex: 0
    });
  },
  createSession: async () => {
    const { xlsxPath, sheetName, usernameColIndex, browser } = get();
    if (!xlsxPath || !sheetName) return;
    set({ loading: true });
    try {
      const bridge = ipc();
      if (!bridge) return;
      const result = await bridge.createSession(xlsxPath, sheetName, usernameColIndex, browser);
      set({
        session: result.session,
        progress: result.progress,
        warnings: result.warnings,
        fileWarning: undefined
      });
    } finally {
      set({ loading: false });
    }
  },
  run: async () => {
    set({ loading: true });
    try {
      const bridge = ipc();
      if (!bridge) return;
      const payload = await bridge.run();
      applyPayload(set, payload);
    } finally {
      set({ loading: false });
    }
  },
  decision: async (kind) => {
    set({ loading: true });
    try {
      const bridge = ipc();
      if (!bridge) return;
      const payload = await bridge.decision(kind);
      applyPayload(set, payload);
    } finally {
      set({ loading: false });
    }
  },
  skip: async () => {
    set({ loading: true });
    try {
      const bridge = ipc();
      if (!bridge) return;
      const payload = await bridge.skip();
      applyPayload(set, payload);
    } finally {
      set({ loading: false });
    }
  },
  pause: async () => {
    const bridge = ipc();
    if (!bridge) return;
    const payload = await bridge.pause();
    applyPayload(set, payload);
  },
  resume: async () => {
    set({ loading: true });
    try {
      const bridge = ipc();
      if (!bridge) return;
      const payload = await bridge.resume();
      applyPayload(set, payload);
    } finally {
      set({ loading: false });
    }
  },
  stop: async () => {
    const bridge = ipc();
    if (!bridge) return;
    const payload = await bridge.stop();
    set({
      session: payload.session,
      progress: payload.progress,
      fileWarning: undefined,
      xlsxPath: "",
      sheetName: "",
      headers: [],
      warnings: []
    });
  },
  hydrate: async () => {
    const bridge = ipc();
    if (!bridge) {
      console.warn("ig-unf: open this app with Electron (npm run dev). Vite in a normal browser has no file/IPC access.");
      return;
    }
    const payload = await bridge.getSession();
    applyPayload(set, payload);
    if (payload.session?.xlsxPath) {
      set({
        xlsxPath: payload.session.xlsxPath,
        sheetName: payload.session.sheetName,
        usernameColIndex: payload.session.usernameColIndex
      });
    }
  },
  exportHistory: async () => {
    const bridge = ipc();
    if (!bridge) return;
    await bridge.exportHistory();
  }
}));
