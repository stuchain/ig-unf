/// <reference types="vite/client" />

import type { BrowserType, SessionPayload, TriageDecision, XlsxPreview } from "../shared/types";

export interface IgUnfAPI {
  pickXlsx: () => Promise<XlsxPreview | null>;
  createSession: (xlsxPath: string, sheetName: string, usernameColIndex: number, browser: BrowserType) => Promise<{
    session: import("../shared/types").RunnerSession;
    progress: import("../shared/types").ProgressSummary;
    warnings: string[];
  }>;
  getSession: () => Promise<SessionPayload>;
  setSessionBrowser: (browser: BrowserType) => Promise<SessionPayload>;
  run: () => Promise<SessionPayload>;
  decision: (d: TriageDecision) => Promise<SessionPayload>;
  skip: () => Promise<SessionPayload>;
  pause: () => Promise<SessionPayload>;
  resume: () => Promise<SessionPayload>;
  stop: () => Promise<SessionPayload>;
  exportHistory: () => Promise<{ exported: boolean; filePath?: string }>;
}

declare global {
  interface Window {
    /** Present only when the UI runs inside Electron (preload). */
    igUnfAPI?: IgUnfAPI;
  }
}

export {};
