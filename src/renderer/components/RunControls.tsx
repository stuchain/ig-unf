import { Pause, Play, SkipForward, Square, Download, UserMinus, VolumeX, UserCheck } from "lucide-react";
import { useRunnerStore } from "../state/useRunnerStore";

export function RunControls() {
  const { session, xlsxPath, loading, createSession, run, pause, resume, decision, skip, stop, exportHistory } = useRunnerStore();

  const canStart = Boolean(xlsxPath);
  const isRunning = session?.state === "running";
  const isPaused = session?.state === "paused";

  return (
    <section className="glass rounded-2xl p-5">
      <h2 className="mb-4 text-lg font-semibold">Run controls</h2>
      <p className="mb-4 text-xs text-slate-400">
        Decisions color the current row in Excel and save immediately. Use an external browser if Instagram blocks the embedded view.
      </p>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <button
          type="button"
          disabled={!canStart || loading}
          onClick={() =>
            void (async () => {
              if (session) {
                await stop();
              }
              await createSession();
              await run();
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
      <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <button
          type="button"
          disabled={!session || loading}
          onClick={() => void decision("keep")}
          className="rounded-xl bg-emerald-700 px-4 py-2 disabled:opacity-40"
        >
          <UserCheck className="mr-2 inline" size={16} />
          Keep
        </button>
        <button
          type="button"
          disabled={!session || loading}
          onClick={() => void decision("remove")}
          className="rounded-xl bg-rose-800 px-4 py-2 disabled:opacity-40"
        >
          <UserMinus className="mr-2 inline" size={16} />
          Remove
        </button>
        <button
          type="button"
          disabled={!session || loading}
          onClick={() => void decision("mute")}
          className="rounded-xl bg-amber-600 px-4 py-2 disabled:opacity-40"
        >
          <VolumeX className="mr-2 inline" size={16} />
          Mute
        </button>
        <button
          type="button"
          disabled={!session || loading}
          onClick={() => void skip()}
          className="rounded-xl bg-slate-600 px-4 py-2 disabled:opacity-40"
        >
          <SkipForward className="mr-2 inline" size={16} />
          Skip
        </button>
      </div>
      <div className="mt-4">
        <button type="button" onClick={() => void exportHistory()} className="rounded-xl bg-indigo-700 px-4 py-2">
          <Download className="mr-2 inline" size={16} />
          Export history JSON
        </button>
      </div>
    </section>
  );
}
