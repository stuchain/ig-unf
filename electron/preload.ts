import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { Bridge } from "../src/shared/api";

// A sandboxed preload can only load Electron itself, so channel names are repeated here.
function subscribe<T>(channel: string, listener: (value: T) => void): () => void {
  const handler = (_event: unknown, value: T) => listener(value);
  ipcRenderer.on(channel, handler);
  return () => { ipcRenderer.removeListener(channel, handler); };
}

const bridge: Bridge = {
  call: (method, args) => ipcRenderer.invoke("ig-unf:call", method, args),
  pathForFile: (file) => webUtils.getPathForFile(file),
  onDownload: (listener) => subscribe("ig-unf:download", listener),
  onUnavailable: (listener) => subscribe("ig-unf:unavailable", listener),
  onUpdate: (listener) => subscribe("ig-unf:update", listener),
  onShortcut: (listener) => subscribe("ig-unf:shortcut", listener)
};
contextBridge.exposeInMainWorld("igUnf", bridge);
