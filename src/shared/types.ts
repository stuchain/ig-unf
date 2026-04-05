export type BrowserType = "chrome" | "brave" | "firefox" | "edge" | "embedded";

/** `prior` = TriageStatus cell was non-empty but not keep/remove/mute (still skip when resuming). */
export type TriageStatus = "pending" | "in_progress" | "keep" | "remove" | "mute" | "prior";

export type TriageDecision = "keep" | "remove" | "mute";

export interface FollowerRow {
  index: number;
  sheetRow: number;
  handle: string;
  profileUrl: string;
  status: TriageStatus;
}

export interface FileSnapshot {
  mtimeMs: number;
  size: number;
}

export interface RunnerSession {
  id: string;
  xlsxPath: string;
  sheetName: string;
  usernameColIndex: number;
  browser: BrowserType;
  rows: FollowerRow[];
  currentIndex: number;
  fileSnapshot: FileSnapshot;
  rowCountSnapshot: number;
  startedAt: string;
  updatedAt: string;
  state: "idle" | "ready" | "running" | "paused" | "completed" | "error";
}

export interface ProgressSummary {
  total: number;
  decided: number;
  keep: number;
  remove: number;
  mute: number;
  prior: number;
  pending: number;
  percent: number;
}

export interface XlsxPreview {
  xlsxPath: string;
  sheetName: string;
  headers: string[];
  warnings: string[];
}

export interface SessionPayload {
  session: RunnerSession | null;
  progress: ProgressSummary;
  fileWarning?: string;
}
