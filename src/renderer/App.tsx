import { useEffect, useState, type DragEvent } from "react";
import { Undo2, X } from "lucide-react";
import { accountsToDo } from "../shared/lists";
import type { BrowserType } from "../shared/types";
import { bridge } from "./api";
import { GetExportView } from "./components/GetExportView";
import { ExportPreviewDialog, WorkbookPreviewDialog } from "./components/ImportDialogs";
import { ListsView } from "./components/ListsView";
import { ReviewView } from "./components/ReviewView";
import { Logo } from "./components/Dots";
import { Button, selectClass } from "./components/ui";
import { UpdateStatus } from "./components/Updates";
import { handleShortcut, onKeyDown } from "./shortcuts";
import { useStore } from "./state/useStore";

const CHECK_MS = 5000;

export function App() {
  const { ready, view, load, checkDownloads, loadSuggestions, showUpdate, receiveDownload, profileUnavailable } = useStore();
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
    const stopUpdates = bridge().onUpdate(showUpdate);
    return () => { stopDownloads(); stopShortcuts(); stopUnavailable(); stopUpdates(); };
  }, [ready, receiveDownload, profileUnavailable, showUpdate]);
  useEffect(() => {
    // Look for new downloads and suggestions, but not in the middle of a review.
    if (!ready || view === "review") return;
    const check = () => { void checkDownloads(); void loadSuggestions(); };
    check();
    const timer = setInterval(() => { if (!document.hidden) check(); }, CHECK_MS);
    return () => clearInterval(timer);
  }, [ready, view, checkDownloads, loadSuggestions]);

  return <div className="flex h-screen flex-col" {...drop.handlers}>
    <Header />
    <Message />
    {ready ? <main className="flex min-h-0 flex-1 flex-col">
      {view === "review" ? <ReviewView /> : view === "getExport" ? <><OfferStrip /><GetExportView /></> : <ListsView />}
    </main> : null}
    <ExportPreviewDialog />
    <WorkbookPreviewDialog />
    {drop.active ? <div className="pointer-events-none fixed inset-0 z-30 grid place-items-center bg-white/90 text-4xl font-semibold tracking-tight">Drop the export here</div> : null}
  </div>;
}

function Header() {
  const { view, queue, accounts, busy, browser, undoLabel, show, openQueue, undo, setBrowser } = useStore();
  const todo = accountsToDo(Object.values(accounts)).length;
  const tab = (active: boolean) => (active ? "" : "font-medium text-soft");
  const inTodo = view === "review" && queue === "todo";
  return <header className="flex flex-wrap items-center gap-2 px-6 py-2.5">
    <Logo className="mr-2" />
    <nav className="flex gap-1">
      <Button look="quiet" className={tab(!inTodo)} aria-current={inTodo ? undefined : "page"} onClick={() => show("lists")}>Lists</Button>
      <Button look="quiet" className={tab(inTodo)} aria-current={inTodo ? "page" : undefined} disabled={!todo && !inTodo} onClick={() => openQueue("todo")}>To do on Instagram ({todo})</Button>
    </nav>
    <div className="ml-auto flex items-center gap-3">
      <UpdateStatus />
      <Button look="quiet" disabled={!undoLabel || busy} onClick={() => void undo()} title="Ctrl+Z. Only changes the app, not Instagram."><Undo2 size={16} />{undoLabel ? `Undo: ${undoLabel}` : "Undo"}</Button>
      <label className="flex items-center gap-2 text-sm text-soft">Open profiles in
        <select value={browser} disabled={busy} onChange={(event) => void setBrowser(event.target.value as BrowserType)} className={`${selectClass} text-ink`}>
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
  return <div role={error ? "alert" : "status"} className={`flex items-center justify-between gap-4 px-6 py-2.5 text-sm font-medium ${error ? "bg-ink text-white" : "bg-fog"}`}>
    <span className="break-words">{error ?? notice}</span>
    <button type="button" aria-label="Dismiss" onClick={dismissMessage}><X size={16} /></button>
  </div>;
}

function OfferStrip() {
  const { offer, busy, previewExport } = useStore();
  if (!offer) return null;
  return <div role="status" className="flex items-center justify-between gap-4 bg-fog px-6 py-2 text-sm">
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
