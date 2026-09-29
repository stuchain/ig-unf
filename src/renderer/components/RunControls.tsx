import { Pause, Play, SkipForward, Square, Download, UserMinus, VolumeX, UserCheck } from "lucide-react";
import { useRunnerStore } from "../state/useRunnerStore";

export function RunControls() {
  const { session, xlsxPath, previewRows, loading, undoLabel, undo, createSession, run, pause, resume, decision, skip, stop, exportHistory, setDone } = useRunnerStore();

  const canStart = Boolean(xlsxPath && previewRows.length);
  const current = session?.rows[session.currentIndex];
  const isRunning = session?.state === "running";
  const isPaused = session?.state === "paused";

  return (
    <section className="glass rounded-2xl p-5">
      <h2 className="mb-4 text-lg font-semibold">Run controls</h2>
      <p className="mb-4 text-xs text-slate-400">
        Record your decision here. After completing the action in Instagram, check Done in the account list. Changes save to Excel immediately.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={!canStart || loading}
          onClick={() =>
            void (async () => {
              if (await createSession()) await run();
            })()
          }
          className="rounded-xl bg-gradient-to-r from-accent to-accent2 px-4 py-2 font-semibold text-black disabled:opacity-40"
        >
          <Play className="mr-2 inline" size={16} />
          {session ? "Restart run" : "Run"}
        </button>
        <button
          type="button"
          disabled={!isRunning || loading}
          onClick={() => void pause()}
          className="rounded-xl bg-slate-700 px-4 py-2 disabled:opacity-40"
        >
          <Pause className="mr-2 inline" size={16} />
          Pause
        </button>
        <button
          type="button"
          disabled={!isPaused || loading}
          onClick={() => void resume()}
          className="rounded-xl bg-slate-700 px-4 py-2 disabled:opacity-40"
        >
          <Play className="mr-2 inline" size={16} />
          Resume
        </button>
        <button
          type="button"
          disabled={!session || loading}
          onClick={() => void stop()}
          className="rounded-xl bg-rose-700 px-4 py-2 disabled:opacity-40"
        >
          <Square className="mr-2 inline" size={16} />
          Stop
        </button>
      </div>
      {current ? <div className="mt-4 rounded-xl bg-slate-900/70 p-3 text-sm">
        <p className="break-all">Reviewing: <strong>{current.handle}</strong></p>
        <p className="mt-1 text-xs text-slate-400">Decision: {current.decisionText || "Undecided"} · {current.done ? "Done" : "Not marked done"}</p>
        {["keep", "remove", "mute"].includes(current.status) ? <label className="mt-2 flex items-center gap-2">
          <input type="checkbox" checked={Boolean(current.done)} disabled={loading} onChange={(event) => void setDone(current.index, event.target.checked)} />
          I have completed this action
        </label> : null}
      </div> : null}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={!current || isPaused || loading}
          onClick={() => void decision("keep")}
          className="rounded-xl bg-emerald-700 px-4 py-2 disabled:opacity-40"
        >
          <UserCheck className="mr-2 inline" size={16} />
          Keep
        </button>
        <button
          type="button"
          disabled={!current || isPaused || loading}
          onClick={() => void decision("remove")}
          className="rounded-xl bg-rose-800 px-4 py-2 disabled:opacity-40"
        >
          <UserMinus className="mr-2 inline" size={16} />
          Remove
        </button>
        <button
          type="button"
          disabled={!current || isPaused || loading}
          onClick={() => void decision("mute")}
          className="rounded-xl bg-amber-600 px-4 py-2 disabled:opacity-40"
        >
          <VolumeX className="mr-2 inline" size={16} />
          Mute
        </button>
        <button
          type="button"
          disabled={!current || isPaused || loading}
          onClick={() => void skip()}
          className="rounded-xl bg-slate-600 px-4 py-2 disabled:opacity-40"
        >
          <SkipForward className="mr-2 inline" size={16} />
          Skip
        </button>
      </div>
      <div className="mt-4">
        <button type="button" disabled={!undoLabel || loading} onClick={() => void undo()} title={undoLabel}
          className="mb-3 mr-3 rounded-xl bg-slate-700 px-4 py-2 disabled:opacity-40">Undo last change</button>
        {undoLabel ? <p className="mb-3 text-xs text-slate-400">Undo: {undoLabel}. Workbook changes only; Instagram actions are manual.</p> : null}
        <button type="button" disabled={loading} onClick={() => void exportHistory()} className="rounded-xl bg-indigo-700 px-4 py-2 disabled:opacity-40">
          <Download className="mr-2 inline" size={16} />
          Export history JSON
        </button>
      </div>
    </section>
  );
}
