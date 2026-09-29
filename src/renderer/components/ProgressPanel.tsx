import { motion } from "framer-motion";
import { useRunnerStore } from "../state/useRunnerStore";

export function ProgressPanel() {
  const { progress, session, fileWarning, lastError } = useRunnerStore();
  const current = session?.rows[session.currentIndex];
  const elapsedMs = session ? Date.now() - new Date(session.startedAt).getTime() : 0;
  const avgMs = progress.decided > 0 ? Math.round(elapsedMs / progress.decided) : 0;
  const etaMs = avgMs * progress.pending;

  return (
    <section className="glass rounded-2xl p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Progress</h2>
        <span className="rounded-lg bg-accent/20 px-2 py-1 text-xs text-accent">{session?.state ?? "idle"}</span>
      </div>
      {fileWarning ? (
        <div className="mb-3 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-200">{fileWarning}</div>
      ) : null}
      {lastError ? (
        <div role="alert" className="mb-3 rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs text-rose-200">
          <span className="font-semibold">Error: </span>
          {lastError}
          {/EPERM|EBUSY|EACCES/i.test(lastError) ? <span className="mt-2 block text-rose-300/80">Close the workbook in Excel if it is open, then try again.</span> : null}
        </div>
      ) : null}
      <div className="h-4 overflow-hidden rounded-full bg-slate-800">
        <motion.div
          className="h-full bg-gradient-to-r from-accent to-accent2"
          animate={{ width: `${progress.percent}%` }}
          transition={{ duration: 0.35 }}
        />
      </div>
      <p className="mt-2 text-sm text-slate-300">{progress.percent}% decided</p>
      <p className="mt-2 text-sm text-slate-300">{session?.rows.filter((row) => ["remove", "mute"].includes(row.status) && !row.done).length ?? 0} actions to complete in Instagram · {session?.rows.filter((row) => row.done).length ?? 0} marked done</p>
      <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
        <Stat label="Total" value={progress.total} />
        <Stat label="Decided" value={progress.decided} />
        <Stat label="Keep" value={progress.keep} />
        <Stat label="Remove" value={progress.remove} />
        <Stat label="Mute" value={progress.mute} />
        <Stat label="Other status" value={progress.prior} />
        <Stat label="Pending" value={progress.pending} />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="col-span-2 rounded-xl bg-slate-900/70 p-3">
          <p className="text-xs text-slate-400">Current profile</p>
          <p className="text-sm font-semibold break-all">{current?.profileUrl ?? "—"}</p>
        </div>
        <div className="rounded-xl bg-slate-900/70 p-3">
          <p className="text-xs text-slate-400">Avg time / row</p>
          <p className="text-sm font-semibold">{avgMs ? `${Math.round(avgMs / 1000)}s` : "—"}</p>
        </div>
        <div className="rounded-xl bg-slate-900/70 p-3">
          <p className="text-xs text-slate-400">ETA (rough)</p>
          <p className="text-sm font-semibold">{etaMs ? `${Math.round(etaMs / 1000)}s` : "—"}</p>
        </div>
      </div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl bg-slate-900/70 p-3">
      <p className="text-xs text-slate-400">{label}</p>
      <p className="text-xl font-semibold">{value}</p>
    </div>
  );
}
