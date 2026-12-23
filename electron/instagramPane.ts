import path from "node:path";
import fs from "node:fs";
import { session, shell, type BrowserWindow, type Input, type WebContents } from "electron";
import { isAllowedInPane } from "../src/shared/instagram";
import type { DownloadOffer } from "../src/shared/types";

export const PANE_PARTITION = "persist:ig-unf";

/** True when the page's focused element takes typing, or cannot be inspected (such as another site's frame). */
const IS_TYPING = `(() => {
  let element = document.activeElement;
  while (element && element.shadowRoot && element.shadowRoot.activeElement) element = element.shadowRoot.activeElement;
  return Boolean(element && (element.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "IFRAME", "FRAME"].includes(element.tagName)));
})()`;
const ISOLATED_WORLD = 1000;

/** Limits what the embedded Instagram page can do, and connects its shortcuts and downloads to the app. */
export function setUpInstagramPane(window: BrowserWindow): void {
  window.webContents.on("will-attach-webview", (event, preferences, params) => {
    delete preferences.preload;
    preferences.nodeIntegration = false;
    preferences.contextIsolation = true;
    preferences.sandbox = true;
    if (params.partition !== PANE_PARTITION || !(params.src === "about:blank" || isAllowedInPane(params.src))) event.preventDefault();
  });
  window.webContents.on("did-attach-webview", (_event, pane) => {
    pane.on("will-navigate", (event) => {
      if (isAllowedInPane(event.url)) return;
      event.preventDefault();
      openOutside(event.url);
    });
    pane.setWindowOpenHandler(({ url }) => {
      if (isAllowedInPane(url)) void pane.loadURL(url).catch(() => undefined);
      else openOutside(url);
      return { action: "deny" };
    });
    pane.on("before-input-event", (_inputEvent, input) => { void forwardShortcut(window, pane, input); });
  });
}

/** Exports downloaded inside the pane go to the Downloads folder and are offered for import straight away. */
export function setUpPaneDownloads(downloadsFolder: string, notify: (offer: DownloadOffer) => void): void {
  session.fromPartition(PANE_PARTITION).on("will-download", (_event, item) => {
    const fileName = path.basename(item.getFilename());
    if (!/\.zip$/i.test(fileName)) return;
    const target = freePath(downloadsFolder, fileName);
    item.setSavePath(target);
    item.once("done", (_doneEvent, state) => {
      if (state === "completed") notify({ path: target, fileName: path.basename(target), modifiedAt: new Date().toISOString() });
    });
  });
}

function freePath(folder: string, fileName: string): string {
  const { name, ext } = path.parse(fileName);
  let candidate = path.join(folder, fileName);
  for (let n = 1; fs.existsSync(candidate); n++) candidate = path.join(folder, `${name} (${n})${ext}`);
  return candidate;
}

function openOutside(url: string): void {
  if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
}

/** The pane is a separate page, so the app does not see its key presses. Anything you type into Instagram stays there. */
async function forwardShortcut(window: BrowserWindow, pane: WebContents, input: Input): Promise<void> {
  if (input.type !== "keyDown" || input.isAutoRepeat || input.alt) return;
  const key = input.key.toLowerCase();
  const command = input.control || input.meta;
  if (command ? key !== "z" || input.shift : !/^[123krmsd]$/.test(key)) return;
  const typing = await pane.executeJavaScriptInIsolatedWorld(ISOLATED_WORLD, [{ code: IS_TYPING }]).catch(() => true);
  if (typing === false && !window.isDestroyed()) window.webContents.send("ig-unf:shortcut", command ? "undo" : key);
}
