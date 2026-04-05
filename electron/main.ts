import path from "node:path";
import { app, BrowserWindow, dialog, ipcMain } from "electron";
import { BrowserController } from "../src/main/services/browserController";
import {
  applyDecisionToRow,
  fileSnapshotMismatch,
  getFileSnapshot,
  loadFollowerRows,
  parseXlsxPreview,
  syncAllRowFillsFromTriageStatus
} from "../src/main/services/xlsxService";
import { appendHistory, clearSession, exportHistory, loadSession, saveSession } from "../src/main/services/sessionService";
import { computeProgress } from "../src/shared/progress";
import {
  advanceAfterDecision,
  advanceSkip,
  applyPendingCursor,
  searchCurrentForEmbedded
} from "../src/main/runner/runnerLogic";
import type { BrowserType, RunnerSession, SessionPayload, TriageDecision } from "../src/shared/types";

const browserController = new BrowserController();
let mainWindow: BrowserWindow | null = null;
let session: RunnerSession | null = null;

function isDev(): boolean {
  return Boolean(process.env.VITE_DEV_SERVER_URL);
}

async function buildSessionPayload(): Promise<SessionPayload> {
  const progress = computeProgress(session);
  if (!session) {
    return { session: null, progress };
  }
  try {
    const snap = await getFileSnapshot(session.xlsxPath);
    if (fileSnapshotMismatch(session.fileSnapshot, snap)) {
      return {
        session,
        progress,
        fileWarning: "Workbook changed on disk since this session started. Stop and restart the run if rows moved."
      };
    }
  } catch {
    return { session, progress, fileWarning: "Workbook file is missing or unreadable." };
  }
  return { session, progress };
}

/** Re-read workbook so TriageStatus matches Excel, then skip to first row without a status. */
async function resyncSessionFromWorkbook(): Promise<void> {
  if (!session) return;
  try {
    const { rows } = await loadFollowerRows(session.xlsxPath, session.sheetName, session.usernameColIndex);
    session.rows = rows;
    session.rowCountSnapshot = rows.length;
    await syncAllRowFillsFromTriageStatus(session.xlsxPath, session.sheetName, session.usernameColIndex);
    session.fileSnapshot = await getFileSnapshot(session.xlsxPath);
    applyPendingCursor(session);
  } catch {
    // Missing or unreadable file — keep existing session as-is.
  }
}

async function searchCurrent(): Promise<void> {
  if (!session) throw new Error("Session not loaded.");
  const cur = session.rows[session.currentIndex];
  if (cur && cur.status !== "pending" && cur.status !== "in_progress") {
    applyPendingCursor(session);
  }
  const row = session.rows[session.currentIndex];
  const nowIso = new Date().toISOString();

  const hasRow = searchCurrentForEmbedded(session, nowIso);
  if (!hasRow) return;

  if (session.browser !== "embedded" && row) {
    await browserController.navigate(session.browser, row.profileUrl);
  }
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1180,
    minHeight: 780,
    backgroundColor: "#07070f",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true
    }
  });

  if (isDev()) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL as string);
  } else {
    void mainWindow.loadFile(path.join(process.cwd(), "dist", "index.html"));
  }
}

app.whenReady().then(async () => {
  // Load + resync before any window loads so the first session:get sees the correct cursor
  // (first row still pending in Excel), not stale JSON from the last run.
  session = await loadSession();
  if (session) {
    await resyncSessionFromWorkbook();
    await saveSession(session);
  }
  createWindow();
});

app.on("window-all-closed", async () => {
  await browserController.close();
  if (process.platform !== "darwin") {
    app.quit();
  }
});

ipcMain.handle("dialog:pickXlsx", async () => {
  const result = await dialog.showOpenDialog({
    title: "Select Excel workbook",
    filters: [{ name: "Excel", extensions: ["xlsx", "xlsm"] }],
    properties: ["openFile"]
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const xlsxPath = result.filePaths[0];
  const preview = await parseXlsxPreview(xlsxPath);
  return preview;
});

ipcMain.handle(
  "session:create",
  async (_event, xlsxPath: string, sheetName: string, usernameColIndex: number, browser: BrowserType) => {
    const { rows, warnings } = await loadFollowerRows(xlsxPath, sheetName, usernameColIndex);
    await syncAllRowFillsFromTriageStatus(xlsxPath, sheetName, usernameColIndex);
    const fileSnapshot = await getFileSnapshot(xlsxPath);
    session = {
      id: `${Date.now()}`,
      xlsxPath,
      sheetName,
      usernameColIndex,
      browser,
      rows,
      currentIndex: 0,
      fileSnapshot,
      rowCountSnapshot: rows.length,
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      state: "ready"
    };
    applyPendingCursor(session);
    await saveSession(session);
    const progress = computeProgress(session);
    return { session, progress, warnings };
  }
);

ipcMain.handle("session:get", async () => buildSessionPayload());

ipcMain.handle("session:setBrowser", async (_event, browser: BrowserType) => {
  if (!session) return buildSessionPayload();

  session.browser = browser;
  session.updatedAt = new Date().toISOString();
  await saveSession(session);

  if (session.state === "ready" || session.state === "running" || session.state === "paused") {
    await searchCurrent();
    await saveSession(session);
  }

  return buildSessionPayload();
});

ipcMain.handle("runner:run", async () => {
  if (!session) throw new Error("No active session.");
  await resyncSessionFromWorkbook();
  await searchCurrent();
  await saveSession(session);
  return buildSessionPayload();
});

ipcMain.handle("runner:decision", async (_event, decision: TriageDecision) => {
  if (!session) throw new Error("No active session.");
  const row = session.rows[session.currentIndex];
  if (!row) throw new Error("No current row.");

  await applyDecisionToRow(session.xlsxPath, session.sheetName, row.sheetRow, decision);
  session.fileSnapshot = await getFileSnapshot(session.xlsxPath);

  const nowIso = new Date().toISOString();
  const hasMore = advanceAfterDecision(session, decision, nowIso);

  if (!hasMore) {
    await appendHistory(session);
  } else if (session.browser !== "embedded") {
    const next = session.rows[session.currentIndex];
    if (next) {
      await browserController.navigate(session.browser, next.profileUrl);
    }
  }

  await saveSession(session);
  return buildSessionPayload();
});

ipcMain.handle("runner:skip", async () => {
  if (!session) throw new Error("No active session.");

  const nowIso = new Date().toISOString();
  const hasMore = advanceSkip(session, nowIso);

  if (!hasMore) {
    await appendHistory(session);
  } else if (session.browser !== "embedded") {
    const next = session.rows[session.currentIndex];
    if (next) {
      await browserController.navigate(session.browser, next.profileUrl);
    }
  }

  await saveSession(session);
  return buildSessionPayload();
});

ipcMain.handle("runner:pause", async () => {
  if (!session) throw new Error("No active session.");
  session.state = "paused";
  await saveSession(session);
  return buildSessionPayload();
});

ipcMain.handle("runner:resume", async () => {
  if (!session) throw new Error("No active session.");
  await resyncSessionFromWorkbook();
  await searchCurrent();
  await saveSession(session);
  return buildSessionPayload();
});

ipcMain.handle("runner:stop", async () => {
  await browserController.close();
  if (session) {
    session.state = "completed";
    await appendHistory(session);
  }
  await clearSession();
  session = null;
  return buildSessionPayload();
});

ipcMain.handle("history:export", async () => {
  const result = await dialog.showSaveDialog({
    title: "Export run history",
    defaultPath: "ig-unf-run-history.json",
    filters: [{ name: "JSON", extensions: ["json"] }]
  });
  if (result.canceled || !result.filePath) return { exported: false };
  await exportHistory(result.filePath);
  return { exported: true, filePath: result.filePath };
});
