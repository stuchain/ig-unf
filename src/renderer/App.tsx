import { useEffect, useState, type DragEvent } from "react";
import { Undo2 } from "lucide-react";
import { accountsToDo } from "../shared/lists";
import type { BrowserType } from "../shared/types";
import { bridge } from "./api";
import { GetExportView } from "./components/GetExportView";
import { ExportPreviewDialog, WorkbookPreviewDialog } from "./components/ImportDialogs";
import { HistoryView } from "./components/HistoryView";
import { ListsView } from "./components/ListsView";
import { Messages } from "./components/Messages";
import { ReviewView } from "./components/ReviewView";
import { Logo } from "./components/Dots";
import { Button, selectClass } from "./components/ui";
import { UpdateStatus } from "./components/Updates";
import { handleShortcut, onKeyDown } from "./shortcuts";
import { useStore } from "./state/useStore";

const CHECK_MS = 5000;
const UNDO_KEYS = navigator.platform.startsWith("Mac") ? "⌘Z" : "Ctrl+Z";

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
    {ready ? <main className="relative flex min-h-0 flex-1 flex-col">
      {view === "review" ? <ReviewView /> : view === "getExport" ? <><OfferStrip /><GetExportView /></> : view === "history" ? <><OfferStrip /><HistoryView /></> : <ListsView />}
      {view === "review" ? null : <Messages className="bottom-6" />}
    </main> : <Messages className="bottom-6" />}
    <ExportPreviewDialog />
    <WorkbookPreviewDialog />
    {drop.active ? <div className="pointer-events-none fixed inset-0 z-30 appear grid place-items-center bg-paper/90 text-4xl font-semibold tracking-tight"><span className="pop">Drop the export here</span></div> : null}
  </div>;
}

function Header() {
  const { view, queue, accounts, history, busy, browser, undoLabel, show, openQueue, undo, setBrowser } = useStore();
  const todo = accountsToDo(Object.values(accounts)).length;
  const tab = (active: boolean) => (active ? "" : "text-soft hover:text-ink");
  const inTodo = view === "review" && queue === "todo";
  const inHistory = view === "history";
  const inLists = !inTodo && !inHistory;
  return <header className="flex items-center gap-2 px-6 py-2.5">
    <Logo className="mr-2" />
    <nav className="flex shrink-0 gap-1">
      <Button look="quiet" className={tab(inLists)} aria-current={inLists ? "page" : undefined} onClick={() => show("lists")}>Lists</Button>
      <Button look="quiet" className={tab(inTodo)} aria-current={inTodo ? "page" : undefined} disabled={!todo && !inTodo} onClick={() => openQueue("todo")}>To do on Instagram ({todo})</Button>
      <Button look="quiet" className={tab(inHistory)} aria-current={inHistory ? "page" : undefined} disabled={!history.length} onClick={() => show("history")}>History</Button>
    </nav>
    {/* Undo gives way when it gets tight, so the bar stays one row and the profile below it stays put. */}
    <div className="ml-auto flex min-w-0 items-center gap-3 whitespace-nowrap [&>*]:shrink-0">
      <UpdateStatus />
      <Button look="quiet" className="min-w-0 !shrink" disabled={!undoLabel || busy} onClick={() => void undo()} title={`${undoLabel ? `Undo: ${undoLabel}. ` : ""}${UNDO_KEYS}. Only changes the app, not Instagram.`}><Undo2 size={16} /><span className="max-w-44 truncate xl:max-w-80">{undoLabel ? `Undo: ${undoLabel}` : "Undo"}</span></Button>
      <label className="flex items-center gap-2 text-sm text-soft"><span className="sr-only xl:not-sr-only">Open profiles in</span>
        <select title="Open profiles in" value={browser} disabled={busy} onChange={(event) => void setBrowser(event.target.value as BrowserType)} className={`${selectClass} text-ink`}>
          <option value="embedded">This window</option><option value="default">Default browser</option><option value="chrome">Chrome</option>
          <option value="brave">Brave</option><option value="firefox">Firefox</option><option value="edge">Edge</option>
        </select>
      </label>
    </div>
  </header>;
}

function OfferStrip() {
  const { offer, busy, previewExport } = useStore();
  if (!offer) return null;
  return <div role="status" className="rise flex items-center justify-between gap-4 bg-fog px-6 py-2 text-sm">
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
