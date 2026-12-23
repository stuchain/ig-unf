import { useEffect, useState, type DragEvent } from "react";
import { Undo2, X } from "lucide-react";
import { accountsToDo } from "../shared/lists";
import type { BrowserType } from "../shared/types";
import { bridge } from "./api";
import { GetExportView } from "./components/GetExportView";
import { ExportPreviewDialog, WorkbookPreviewDialog } from "./components/ImportDialogs";
import { ListsView } from "./components/ListsView";
import { ReviewView } from "./components/ReviewView";
import { Button, selectClass } from "./components/ui";
import { handleShortcut, onKeyDown } from "./shortcuts";
import { useStore } from "./state/useStore";

const CHECK_MS = 5000;

export function App() {
  const { ready, view, load, checkDownloads, loadSuggestions, checkUpdate, receiveDownload, profileUnavailable } = useStore();
  const drop = useExportDrop();

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  useEffect(() => {
    if (!ready) return;
    const stopDownloads = bridge().onDownload(receiveDownload);
    const stopShortcuts = bridge().onShortcut(handleShortcut);
    const stopUnavailable = bridge().onUnavailable((username) => void profileUnavailable(username));
    return () => { stopDownloads(); stopShortcuts(); stopUnavailable(); };
  }, [ready, receiveDownload, profileUnavailable]);
  useEffect(() => {
    // Look for new downloads, suggestions and versions, but not in the middle of a review.
    if (!ready || view === "review") return;
    const check = () => { void checkDownloads(); void loadSuggestions(); void checkUpdate(); };
    check();
    const timer = setInterval(() => { if (!document.hidden) check(); }, CHECK_MS);
    return () => clearInterval(timer);
  }, [ready, view, checkDownloads, loadSuggestions, checkUpdate]);

  return <div className="flex h-screen flex-col" {...drop.handlers}>
    <Header />
    <Message />
    {ready ? <main className="flex min-h-0 flex-1 flex-col">
      {view === "review" ? null : <UpdateStrip />}
      {view === "review" ? <ReviewView /> : view === "getExport" ? <><OfferStrip /><GetExportView /></> : <ListsView />}
    </main> : null}
    <ExportPreviewDialog />
    <WorkbookPreviewDialog />
    {drop.active ? <div className="pointer-events-none fixed inset-0 z-30 grid place-items-center bg-black/70 text-xl font-semibold">Drop the export here</div> : null}
  </div>;
}

function Header() {
  const { view, queue, accounts, busy, browser, undoLabel, show, openQueue, undo, setBrowser } = useStore();
  const todo = accountsToDo(Object.values(accounts)).length;
  const tab = (active: boolean) => (active ? "bg-white/10 text-white" : "");
  const inTodo = view === "review" && queue === "todo";
  return <header className="flex flex-wrap items-center gap-2 border-b border-white/10 px-4 py-2">
    <span className="mr-3 font-semibold text-accent">ig-unf</span>
    <nav className="flex gap-1">
      <Button look="quiet" className={tab(!inTodo)} onClick={() => show("lists")}>Lists</Button>
      <Button look="quiet" className={tab(inTodo)} disabled={!todo && !inTodo} onClick={() => openQueue("todo")}>To do on Instagram ({todo})</Button>
    </nav>
    <div className="ml-auto flex items-center gap-3">
      <Button look="quiet" disabled={!undoLabel || busy} onClick={() => void undo()} title="Ctrl+Z. Only changes the app, not Instagram."><Undo2 size={16} />{undoLabel ? `Undo: ${undoLabel}` : "Undo"}</Button>
      <label className="flex items-center gap-2 text-sm text-slate-400">Open profiles in
        <select value={browser} disabled={busy} onChange={(event) => void setBrowser(event.target.value as BrowserType)} className={`${selectClass} text-white`}>
          <option value="embedded">This window</option><option value="default">Default browser</option><option value="chrome">Chrome</option>
          <option value="brave">Brave</option><option value="firefox">Firefox</option><option value="edge">Edge</option>
        </select>
      </label>
    </div>
  </header>;
}

/** Errors and results, shown on every screen. */
function Message() {
  const { error, notice, dismissMessage } = useStore();
  if (!error && !notice) return null;
  return <div role={error ? "alert" : "status"} className={`flex items-center justify-between gap-4 px-4 py-2 text-sm ${error ? "bg-rose-950 text-rose-100" : "bg-emerald-950 text-emerald-100"}`}>
    <span className="break-words">{error ?? notice}</span>
    <button type="button" aria-label="Dismiss" onClick={dismissMessage}><X size={16} /></button>
  </div>;
}

function UpdateStrip() {
  const { update, busy, installUpdate } = useStore();
  if (!update) return null;
  return <div role="status" className="flex items-center justify-between gap-4 bg-accent/10 px-4 py-2 text-sm">
    <span>Version {update.version} is ready. {update.install === "restart" ? "It is also installed when you close the app."
      : "The app downloads it, opens it and closes. Then drag ig-unf to Applications and choose Replace."}</span>
    <Button look="primary" disabled={busy} onClick={() => void installUpdate()}>{busy ? "Working…" : update.install === "restart" ? "Restart and update" : "Download and open"}</Button>
  </div>;
}

function OfferStrip() {
  const { offer, busy, previewExport } = useStore();
  if (!offer) return null;
  return <div role="status" className="flex items-center justify-between gap-4 bg-accent/10 px-4 py-2 text-sm">
    <span className="break-all">Your export is in Downloads: {offer.fileName}</span>
    <Button look="primary" disabled={busy} onClick={() => void previewExport(offer.path)}>Import this</Button>
  </div>;
}

/** Lets you drop the zip, or its unzipped folder, anywhere on the window. */
function useExportDrop() {
  const previewExport = useStore((s) => s.previewExport);
  const [active, setActive] = useState(false);
  const hasFile = (event: DragEvent) => event.dataTransfer.types.includes("Files");
  return {
    active,
    handlers: {
      onDragOver(event: DragEvent) { if (hasFile(event)) { event.preventDefault(); setActive(true); } },
      onDragLeave(event: DragEvent) { if (!event.relatedTarget) setActive(false); },
      onDrop(event: DragEvent) {
        event.preventDefault();
        setActive(false);
        const file = event.dataTransfer.files[0];
        if (file) void previewExport(bridge().pathForFile(file));
      }
    }
  };
}
