import path from "node:path";
import { app, BrowserWindow, dialog, ipcMain } from "electron";
import { BrowserController } from "../src/main/services/browserController";
import { applyDecisionToRow, carryDecisions, fileSnapshotMismatch, getFileSnapshot, loadFollowerRows, previewWorkbook, setRowDone } from "../src/main/services/xlsxService";
import { ensureWorkbookBackup } from "../src/main/services/workbookSafety";
import { WorkbookUndo } from "../src/main/services/workbookUndo";
import { compareExports } from "../src/main/services/exportComparison";
import { appendHistory, clearSession, exportHistory, loadSession, saveSession } from "../src/main/services/sessionService";
import { computeProgress } from "../src/shared/progress";
import { advanceAfterDecision, advanceSkip, applyPendingCursor, searchCurrentForEmbedded, selectAccount } from "../src/main/runner/runnerLogic";
import type { BrowserType, FileSnapshot, RunnerSession, SessionPayload, TriageDecision, WorkbookSelection } from "../src/shared/types";

const browserController = new BrowserController();
const undo = new WorkbookUndo();
let mainWindow: BrowserWindow | null = null;
let session: RunnerSession | null = null;
let busy = false;
let pendingComparison: {
  previous: WorkbookSelection; current: WorkbookSelection;
  previousSnapshot: FileSnapshot; currentSnapshot: FileSnapshot;
  updates: { sheetRow: number; decisionText: string }[];
} | null = null;

// Serialize user actions so fast clicks cannot race workbook writes or session changes.
function action(channel: string, handler: (...args: any[]) => Promise<unknown>): void {
  ipcMain.handle(channel, async (_event, ...args) => {
    if (busy) throw new Error("Another action is still finishing. Please try again.");
    busy = true;
    try { return await handler(...args); } finally { busy = false; }
  });
}

async function assertUnchanged(filePath: string, snapshot: FileSnapshot): Promise<void> {
  if (fileSnapshotMismatch(snapshot, await getFileSnapshot(filePath))) {
    throw new Error("Workbook changed outside the app. Stop and reload it before continuing.");
  }
}

async function buildSessionPayload(): Promise<SessionPayload> {
  const payload: SessionPayload = { session, progress: computeProgress(session), undoLabel: undo.label };
  if (session) {
    try { await assertUnchanged(session.xlsxPath, session.fileSnapshot); }
    catch (error) { payload.fileWarning = error instanceof Error ? error.message : String(error); }
  }
  return payload;
}

async function resyncSessionFromWorkbook(): Promise<void> {
  if (!session) return;
  const { rows } = await loadFollowerRows(session.xlsxPath, session.sheetName, session.usernameColIndex);
  session.rows = rows;
  session.rowCountSnapshot = rows.length;
  session.fileSnapshot = await getFileSnapshot(session.xlsxPath);
  applyPendingCursor(session);
}

async function navigateCurrent(): Promise<void> {
  if (!session) return;
  const row = session.rows[session.currentIndex];
  if (row && session.browser !== "embedded") await browserController.navigate(session.browser, row.profileUrl);
}

async function persistAndNavigate(): Promise<SessionPayload> {
  if (session) {
    await saveSession(session);
    if (session.state === "completed") await appendHistory(session);
  }
  // Persist successful workbook edits even if opening the external browser fails.
  try { await navigateCurrent(); }
  catch (error) {
    return { ...await buildSessionPayload(), fileWarning: `Saved, but could not open the browser: ${error instanceof Error ? error.message : String(error)}` };
  }
  return buildSessionPayload();
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1480, height: 920, minWidth: 1180, minHeight: 780, backgroundColor: "#07070f",
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, webviewTag: true }
  });
  if (process.env.VITE_DEV_SERVER_URL) void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  else void mainWindow.loadFile(path.join(process.cwd(), "dist", "index.html"));
}

app.whenReady().then(async () => {
  session = await loadSession();
  if (session) {
    try { await resyncSessionFromWorkbook(); await saveSession(session); }
    catch { session.state = "error"; }
  }
  createWindow();
});
app.on("window-all-closed", async () => {
  await browserController.close();
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("dialog:pickXlsx", async () => {
  const result = await dialog.showOpenDialog({ title: "Select Excel workbook", filters: [{ name: "Excel", extensions: ["xlsx"] }], properties: ["openFile"] });
  if (result.canceled || !result.filePaths.length) return null;
  return previewWorkbook(result.filePaths[0]);
});
ipcMain.handle("workbook:preview", async (_event, selection: WorkbookSelection) =>
  previewWorkbook(selection.xlsxPath, selection.sheetName, selection.usernameColIndex));

// Comparing exports is read-only. The preview is tied to both file snapshots.
action("workbook:compare", async (previous: WorkbookSelection, current: WorkbookSelection) => {
  pendingComparison = null;
  if (path.resolve(previous.xlsxPath) === path.resolve(current.xlsxPath)) throw new Error("Select a different previous export.");
  const [previousSnapshot, currentSnapshot] = await Promise.all([getFileSnapshot(previous.xlsxPath), getFileSnapshot(current.xlsxPath)]);
  const [oldRows, newRows] = await Promise.all([
    loadFollowerRows(previous.xlsxPath, previous.sheetName, previous.usernameColIndex),
    loadFollowerRows(current.xlsxPath, current.sheetName, current.usernameColIndex)
  ]);
  await assertUnchanged(previous.xlsxPath, previousSnapshot);
  await assertUnchanged(current.xlsxPath, currentSnapshot);
  const result = compareExports(oldRows.rows, newRows.rows, previous.xlsxPath);
  pendingComparison = { previous, current, previousSnapshot, currentSnapshot, updates: result.updates };
  return result.comparison;
});
action("workbook:carry", async () => {
  if (session) throw new Error("Stop the active run before carrying decisions into another export.");
  if (!pendingComparison) throw new Error("Compare the exports before carrying decisions.");
  const { previous, current, previousSnapshot, currentSnapshot, updates } = pendingComparison;
  await assertUnchanged(previous.xlsxPath, previousSnapshot);
  await assertUnchanged(current.xlsxPath, currentSnapshot);
  let backupPath: string | undefined;
  if (updates.length) {
    backupPath = await ensureWorkbookBackup(current.xlsxPath);
    await carryDecisions(current.xlsxPath, current.sheetName, updates);
  }
  pendingComparison = null;
  return { ...await previewWorkbook(current.xlsxPath, current.sheetName, current.usernameColIndex), backupPath };
});

action("session:create", async (xlsxPath: string, sheetName: string, usernameColIndex: number, browser: BrowserType) => {
  const { rows, warnings } = await loadFollowerRows(xlsxPath, sheetName, usernameColIndex);
  if (!rows.length) throw new Error("No accounts found. Check the selected username column.");
  const fileSnapshot = await getFileSnapshot(xlsxPath);
  const next: RunnerSession = {
    id: `${Date.now()}`, xlsxPath, sheetName, usernameColIndex, browser, rows,
    currentIndex: 0, fileSnapshot, rowCountSnapshot: rows.length,
    startedAt: new Date().toISOString(), updatedAt: new Date().toISOString(), state: "ready"
  };
  applyPendingCursor(next);
  await saveSession(next);
  session = next;
  undo.clear();
  pendingComparison = null;
  return { ...await buildSessionPayload(), warnings };
});
ipcMain.handle("session:get", async () => buildSessionPayload());
action("session:setBrowser", async (browser: BrowserType) => {
  if (!session) return buildSessionPayload();
  session.browser = browser;
  session.updatedAt = new Date().toISOString();
  return persistAndNavigate();
});
action("runner:run", async () => {
  if (!session) throw new Error("No active session.");
  await assertUnchanged(session.xlsxPath, session.fileSnapshot);
  searchCurrentForEmbedded(session);
  return persistAndNavigate();
});
action("runner:select", async (index: number) => {
  if (!session) throw new Error("No active session.");
  await assertUnchanged(session.xlsxPath, session.fileSnapshot);
  selectAccount(session, index);
  return persistAndNavigate();
});
action("runner:decision", async (decision: TriageDecision) => {
  if (!session) throw new Error("No active session.");
  const row = session.rows[session.currentIndex];
  if (!row) throw new Error("No current row.");
  if (!["keep", "remove", "mute"].includes(decision)) throw new Error("Invalid decision.");
  await assertUnchanged(session.xlsxPath, session.fileSnapshot);
  session.backupPath = await ensureWorkbookBackup(session.xlsxPath);
  const before = await undo.capture(session);
  await applyDecisionToRow(session.xlsxPath, session.sheetName, row.sheetRow, decision);
  session.fileSnapshot = await getFileSnapshot(session.xlsxPath);
  advanceAfterDecision(session, decision);
  await undo.commit(before, `${decision} for ${row.handle}`);
  return persistAndNavigate();
});
action("runner:done", async (index: number, done: boolean) => {
  if (!session) throw new Error("No active session.");
  const row = session.rows[index];
  if (!Number.isInteger(index) || !row || typeof done !== "boolean") throw new Error("Invalid account or completion value.");
  await assertUnchanged(session.xlsxPath, session.fileSnapshot);
  session.backupPath = await ensureWorkbookBackup(session.xlsxPath);
  const before = await undo.capture(session);
  await setRowDone(session.xlsxPath, session.sheetName, row.sheetRow, done);
  row.done = done;
  session.fileSnapshot = await getFileSnapshot(session.xlsxPath);
  session.updatedAt = new Date().toISOString();
  await undo.commit(before, `completion for ${row.handle}`);
  await saveSession(session);
  return buildSessionPayload();
});
action("runner:undo", async () => {
  if (!session) throw new Error("No active session.");
  const browser = session.browser;
  session = await undo.restore();
  session.browser = browser;
  return persistAndNavigate();
});
action("runner:skip", async () => {
  if (!session) throw new Error("No active session.");
  advanceSkip(session);
  return persistAndNavigate();
});
action("runner:pause", async () => {
  if (!session) throw new Error("No active session.");
  session.state = "paused";
  await saveSession(session);
  return buildSessionPayload();
});
action("runner:resume", async () => {
  if (!session) throw new Error("No active session.");
  await assertUnchanged(session.xlsxPath, session.fileSnapshot);
  searchCurrentForEmbedded(session);
  return persistAndNavigate();
});
action("runner:stop", async () => {
  await browserController.close();
  if (session) {
    await appendHistory(session);
  }
  await clearSession();
  session = null;
  undo.clear();
  return buildSessionPayload();
});
ipcMain.handle("history:export", async () => {
  const result = await dialog.showSaveDialog({ title: "Export run history", defaultPath: "ig-unf-run-history.json", filters: [{ name: "JSON", extensions: ["json"] }] });
  if (result.canceled || !result.filePath) return { exported: false };
  if (session) await appendHistory(session);
  await exportHistory(result.filePath);
  return { exported: true, filePath: result.filePath };
});
