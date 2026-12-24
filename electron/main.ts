import path from "node:path";
import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from "electron";
import { AppService } from "../src/main/appService";
import { dispatch } from "../src/main/dispatch";
import { defaultSuggestionsFile } from "../src/main/library/suggestions";
import { CALL_CHANNEL } from "../src/shared/api";
import { checkInstagram, setUpInstagramPane, setUpPaneDownloads, takePicture } from "./instagramPane";
import { createUpdater } from "./updates";

const PAGE = path.join(__dirname, "..", "..", "dist", "index.html");
/** The page's own colour, so opening or resizing the window doesn't flash. */
const pageColor = () => (nativeTheme.shouldUseDarkColors ? "#111112" : "#ffffff");
let mainWindow: BrowserWindow | null = null;

// The installed app keeps using the same folder as earlier versions, so the Instagram login carries over.
if (!app.commandLine.hasSwitch("user-data-dir")) app.setPath("userData", path.join(app.getPath("appData"), "ig-unf"));

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1480, height: 920, minWidth: 1000, minHeight: 640, backgroundColor: pageColor(), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: true }
  });
  mainWindow = window;
  window.on("closed", () => { if (mainWindow === window) mainWindow = null; });
  // The app window itself only ever shows the app; a dropped file or a link must not replace it.
  window.webContents.on("will-navigate", (event) => { if (event.url !== window.webContents.getURL()) event.preventDefault(); });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  setUpInstagramPane(window);
  const devServer = app.isPackaged ? undefined : process.env.VITE_DEV_SERVER_URL;
  void (devServer ? window.loadURL(devServer) : window.loadFile(PAGE));
}

async function start(): Promise<void> {
  await app.whenReady();
  const downloadsFolder = (!app.isPackaged && process.env.IG_UNF_DOWNLOADS) || app.getPath("downloads");
  const updater = createUpdater((state) => mainWindow?.webContents.send("ig-unf:update", state));
  const service = await AppService.start({
    dataFolder: app.getPath("userData"),
    downloadsFolder,
    suggestionsFile: (!app.isPackaged && process.env.IG_UNF_SUGGESTIONS) || defaultSuggestionsFile(),
    claudeServerFile: path.join(__dirname, "..", "..", "dist-mcp", "server.js"),
    version: app.getVersion(),
    updater,
    async openFile(file) {
      // An empty answer means it opened. Otherwise show the file, so it can be dragged into Claude.
      if (await shell.openPath(file)) shell.showItemInFolder(file);
    },
    checkInstagram,
    setTheme: (theme) => { nativeTheme.themeSource = theme; },
    takePicture,
    openDefaultBrowser: (url) => shell.openExternal(url),
    async pickFile({ title, name, extension }) {
      const result = await dialog.showOpenDialog({ title, filters: [{ name, extensions: [extension] }], properties: ["openFile"] });
      return result.canceled ? null : result.filePaths[0] ?? null;
    },
    async pickSavePath(defaultName) {
      const result = await dialog.showSaveDialog({ title: "Export to Excel", defaultPath: defaultName, filters: [{ name: "Excel", extensions: ["xlsx"] }] });
      return result.canceled ? null : result.filePath || null;
    }
  });
  ipcMain.handle(CALL_CHANNEL, (event, method: unknown, args: unknown) => {
    if (!mainWindow || event.senderFrame !== mainWindow.webContents.mainFrame) return { ok: false, message: "Unknown request." };
    return dispatch(service, method, args);
  });
  let closing: "no" | "finishing" | "yes" = "no";
  app.on("before-quit", (event) => {
    if (closing === "yes" || (closing === "no" && !service.isSaving && !updater.isReady)) return;
    // Hold the close until decisions are saved and a waiting new version is handed to its installer.
    event.preventDefault();
    if (closing === "finishing") return;
    closing = "finishing";
    void service.whenSaved().then(() => {
      // From here on the app may close: the Windows installer asks it to.
      closing = "yes";
      return updater.installAtQuit();
    }).catch((error: unknown) => console.error("Update not installed:", error)).then(() => app.quit());
  });
  setUpPaneDownloads(downloadsFolder, (offer) => mainWindow?.webContents.send("ig-unf:download", offer));
  createWindow();
  nativeTheme.on("updated", () => mainWindow?.setBackgroundColor(pageColor()));
  void updater.start();
  app.on("activate", () => { if (!mainWindow) createWindow(); });
}

// Two copies of the app would overwrite each other's decisions.
if (app.requestSingleInstanceLock()) {
  app.on("second-instance", () => {
    if (mainWindow?.isMinimized()) mainWindow.restore();
    mainWindow?.focus();
  });
  app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
  start().catch((error: unknown) => {
    dialog.showErrorBox("ig-unf could not start", error instanceof Error ? error.message : String(error));
    app.quit();
  });
} else {
  app.quit();
}
