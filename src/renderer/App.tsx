import { useEffect } from "react";
import { Sparkles } from "lucide-react";
import { ImportPanel } from "./components/ImportPanel";
import { ProgressPanel } from "./components/ProgressPanel";
import { RunControls } from "./components/RunControls";
import { FollowerPreviewTable } from "./components/FollowerPreviewTable";
import { EmbeddedInstagramPanel } from "./components/EmbeddedInstagramPanel";
import { useRunnerStore } from "./state/useRunnerStore";

export function App() {
  const { browser, session, setBrowser, hydrate, loading } = useRunnerStore();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (loading) return;
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(event.target.tagName))) return;
      const key = event.key.toLowerCase();
      const { session, decision, skip, pause, resume, undo, undoLabel } = useRunnerStore.getState();
      if (!session) return;
      if ((event.ctrlKey || event.metaKey) && key === "z") {
        event.preventDefault();
        if (undoLabel) void undo();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (key === "u") { void resume(); return; }
      if (session.state === "paused" || !session.rows[session.currentIndex]) return;
      if (key === "1" || key === "k") void decision("keep");
      if (key === "2" || key === "r") void decision("remove");
      if (key === "3" || key === "m") void decision("mute");
      if (key === "s") void skip();
      if (key === "p") void pause();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [loading]);

  return (
    <main className="min-h-screen p-6">
      <header className="mb-6 flex items-center justify-between rounded-2xl border border-white/10 bg-black/30 p-5">
        <div>
          <p className="text-xs uppercase tracking-widest text-accent">ig-unf</p>
          <h1 className="mt-1 text-3xl font-bold">Instagram follower triage</h1>
        </div>
        <div className="flex items-center gap-3">
          <Sparkles className="text-accent" />
          <select
            aria-label="Browser"
            disabled={loading}
            value={browser}
            onChange={(event) => setBrowser(event.target.value as typeof browser)}
            className="rounded-xl border border-white/20 bg-slate-900 px-3 py-2"
          >
            <option value="chrome">Chrome</option>
            <option value="brave">Brave</option>
            <option value="firefox">Firefox</option>
            <option value="edge">Edge</option>
            <option value="embedded">Embedded</option>
          </select>
        </div>
      </header>

      {session ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="space-y-4 xl:col-span-2">
            {browser === "embedded" ? <EmbeddedInstagramPanel /> : <section className="glass rounded-2xl p-5">
              <h2 className="text-lg font-semibold">External browser</h2>
              <p className="mt-2 text-sm text-slate-400">Profiles open in your selected browser. Record decisions here, complete actions in Instagram, then check Done.</p>
            </section>}
            <FollowerPreviewTable />
          </div>
          <div className="space-y-4 xl:col-span-1">
            <ImportPanel />
            <RunControls />
            <ProgressPanel />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="space-y-4 xl:col-span-2">
            <ImportPanel />
          </div>
          <div className="space-y-4">
            <RunControls />
          </div>
        </div>
      )}
    </main>
  );
}
