import { contextBridge, ipcRenderer } from "electron";
import type { BrowserType, TriageDecision, WorkbookSelection } from "../src/shared/types";

contextBridge.exposeInMainWorld("igUnfAPI", {
  pickXlsx: () => ipcRenderer.invoke("dialog:pickXlsx"),
  previewWorkbook: (selection: WorkbookSelection) => ipcRenderer.invoke("workbook:preview", selection),
  compareExports: (previous: WorkbookSelection, current: WorkbookSelection) => ipcRenderer.invoke("workbook:compare", previous, current),
  carryDecisions: () => ipcRenderer.invoke("workbook:carry"),
  selectAccount: (index: number) => ipcRenderer.invoke("runner:select", index),
  setDone: (index: number, done: boolean) => ipcRenderer.invoke("runner:done", index, done),
  undo: () => ipcRenderer.invoke("runner:undo"),
  createSession: (xlsxPath: string, sheetName: string, usernameColIndex: number, browser: BrowserType) =>
    ipcRenderer.invoke("session:create", xlsxPath, sheetName, usernameColIndex, browser),
  getSession: () => ipcRenderer.invoke("session:get"),
  setSessionBrowser: (browser: BrowserType) => ipcRenderer.invoke("session:setBrowser", browser),
  run: () => ipcRenderer.invoke("runner:run"),
  decision: (d: TriageDecision) => ipcRenderer.invoke("runner:decision", d),
  skip: () => ipcRenderer.invoke("runner:skip"),
  pause: () => ipcRenderer.invoke("runner:pause"),
  resume: () => ipcRenderer.invoke("runner:resume"),
  stop: () => ipcRenderer.invoke("runner:stop"),
  exportHistory: () => ipcRenderer.invoke("history:export")
});
