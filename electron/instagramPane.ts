import path from "node:path";
import fs from "node:fs";
import { session, shell, type BrowserWindow, type Input, type WebContents } from "electron";
import { isAllowedInPane, parseUsername } from "../src/shared/instagram";
import type { DownloadOffer } from "../src/shared/types";

export const PANE_PARTITION = "persist:ig-unf";

/** True when the page's focused element takes typing, or cannot be inspected (such as another site's frame). */
const IS_TYPING = `(() => {
  let element = document.activeElement;
  while (element && element.shadowRoot && element.shadowRoot.activeElement) element = element.shadowRoot.activeElement;
  return Boolean(element && (element.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "IFRAME", "FRAME"].includes(element.tagName)));
})()`;
/**
 * True when a whole line of the page is Instagram's own "not available" message. Text that merely
 * contains those words, such as someone's bio, does not count. English and Greek; for other languages
 * there is a button in the app.
 */
const SHOWS_NOT_AVAILABLE = `(() => {
  const message = /^((sorry, )?(this )?(page|profile) isn.t available|(λυπούμαστε, )?(αυτή )?η σελίδα δεν είναι διαθέσιμη)\\.?$/i;
  return [...document.querySelectorAll("h1, h2, h3, span, div")].some((element) =>
    element.childElementCount === 0 && element.getClientRects().length > 0 && message.test(element.textContent.trim()));
})()`;
const ISOLATED_WORLD = 1000;
/** Instagram fills in its pages after they load, so the message can appear a little later. */
const NOT_AVAILABLE_CHECKS_MS = [300, 700, 1000, 2000, 3000];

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
    watchForUnavailable(window, pane);
    pane.on("before-input-event", (_inputEvent, input) => { void forwardShortcut(window, pane, input); });
  });
}

function watchForUnavailable(window: BrowserWindow, pane: WebContents): void {
  let load = 0;
  pane.on("did-navigate", () => { load++; });
  pane.on("dom-ready", async () => {
    const thisLoad = load;
    const username = parseUsername(pane.getURL());
    if (!username) return;
    for (const wait of NOT_AVAILABLE_CHECKS_MS) {
      await new Promise((resolve) => setTimeout(resolve, wait));
      if (pane.isDestroyed() || window.isDestroyed() || thisLoad !== load || parseUsername(pane.getURL()) !== username) return;
      const found: unknown = await pane.executeJavaScriptInIsolatedWorld(ISOLATED_WORLD, [{ code: SHOWS_NOT_AVAILABLE }]).catch(() => false);
      if (found === true && thisLoad === load && !window.isDestroyed()) {
        window.webContents.send("ig-unf:unavailable", username);
        return;
      }
    }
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
  if (command ? key !== "z" || input.shift : !/^[123afkrmsdx]$/.test(key)) return;
  const typing = await pane.executeJavaScriptInIsolatedWorld(ISOLATED_WORLD, [{ code: IS_TYPING }]).catch(() => true);
  if (typing === false && !window.isDestroyed()) window.webContents.send("ig-unf:shortcut", command ? "undo" : key);
}
