/// <reference types="vite/client" />

import type { BrowserType, ExportComparison, SessionPayload, TriageDecision, WorkbookSelection, XlsxPreview } from "../shared/types";

export interface IgUnfAPI {
  pickXlsx: () => Promise<XlsxPreview | null>;
  previewWorkbook: (selection: WorkbookSelection) => Promise<XlsxPreview>;
  compareExports: (previous: WorkbookSelection, current: WorkbookSelection) => Promise<ExportComparison>;
  carryDecisions: () => Promise<XlsxPreview>;
  selectAccount: (index: number) => Promise<SessionPayload>;
  setDone: (index: number, done: boolean) => Promise<SessionPayload>;
  undo: () => Promise<SessionPayload>;
  createSession: (xlsxPath: string, sheetName: string, usernameColIndex: number, browser: BrowserType) => Promise<SessionPayload & {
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
