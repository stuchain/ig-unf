import { FileUp } from "lucide-react";
import { useRunnerStore } from "../state/useRunnerStore";
import type { FollowerRow } from "../../shared/types";

export function ImportPanel() {
  const { xlsxPath, headers, usernameColIndex, warnings, loading, session, previewRows, previousPreview, comparison,
    backupPath, importNotice, pickXlsx, setUsernameColIndex, pickPrevious, setPreviousColumn, carryDecisions } = useRunnerStore();
  const decided = previewRows.filter((row) => !["pending", "in_progress"].includes(row.status)).length;
  const selectClass = "w-full rounded-xl border border-white/20 bg-slate-900 px-3 py-2 disabled:opacity-50";
  return (
    <section className="glass rounded-2xl p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Workbook</h2>
        <button type="button" onClick={() => void pickXlsx()} disabled={loading || Boolean(session)}
          className="inline-flex items-center gap-2 rounded-xl bg-accent/20 px-3 py-2 font-medium text-accent hover:bg-accent/30 disabled:opacity-50">
          <FileUp size={16} /> Select .xlsx
        </button>
      </div>
      <p className="break-all text-sm text-slate-300">{xlsxPath || "Select your current following list to preview it."}</p>
      {session ? <p className="mt-2 text-xs text-slate-400">Stop the run to import or compare another workbook.</p> : null}
      {headers.length ? (
        <label className="mt-4 block text-sm text-slate-300">
          <span className="mb-1 block">Username / profile column</span>
          <select value={usernameColIndex} disabled={loading || Boolean(session)} onChange={(e) => void setUsernameColIndex(Number(e.target.value))} className={selectClass}>
            {headers.map((h, i) => <option key={`${h}-${i}`} value={i}>{h}</option>)}
          </select>
        </label>
      ) : null}
      {xlsxPath && !session ? (
        <div className="mt-4 space-y-3">
          <div className="rounded-xl bg-slate-900/70 p-3 text-sm" aria-live="polite">
            <strong>{previewRows.length} accounts</strong> · {decided} with decisions · {previewRows.length - decided} undecided
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <caption className="pb-2 text-left text-slate-400">Sample accounts before you start</caption>
              <thead><tr><th className="py-1">Account</th><th>Decision</th><th>Done</th></tr></thead>
              <tbody>{previewRows.slice(0, 5).map((row) => <tr key={row.index} className="border-t border-white/10">
                <td className="py-2 break-all">{row.handle}</td><td>{row.decisionText || "Undecided"}</td><td>{row.done ? "Yes" : "No"}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <p className="text-xs text-slate-400">Previewing does not change the file. A backup is created before the first edit.</p>
          <button type="button" disabled={loading || !previewRows.length} onClick={() => void pickPrevious()}
            className="rounded-xl bg-indigo-700 px-3 py-2 text-sm disabled:opacity-50">Compare with previous export</button>
          {previousPreview ? <label className="block text-sm">
            <span className="mb-2 block break-all text-xs text-slate-400">Previous export: {previousPreview.xlsxPath}</span>
            <span className="mb-1 block">Previous username / profile column</span>
            <select value={previousPreview.usernameColIndex ?? 0} disabled={loading} onChange={(e) => void setPreviousColumn(Number(e.target.value))} className={selectClass}>
              {previousPreview.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
            </select>
          </label> : null}
          {comparison ? <div className="space-y-3 rounded-xl border border-indigo-400/30 p-3 text-sm">
            <p>{comparison.added.length} new · {comparison.absent.length} absent · {comparison.sharedCount} in both</p>
            <AccountList title="New accounts" rows={comparison.added} />
            <AccountList title="Absent from current export" rows={comparison.absent} />
            <p className="text-xs text-slate-400">Absent means missing from this export; it does not confirm an unfollow.</p>
            <p>{comparison.carryCount} earlier decisions can be carried into blank rows.</p>
            {comparison.conflictCount ? <p className="text-amber-200">{comparison.conflictCount} conflicting decisions: current values will be kept.</p> : null}
            {comparison.duplicateCount ? <p className="text-amber-200">{comparison.duplicateCount} duplicate accounts: excluded from carry-forward.</p> : null}
            <p className="text-xs text-slate-400">Completion will stay unchecked for carried decisions so you can verify them again.</p>
            <button type="button" disabled={loading || !comparison.carryCount} onClick={() => void carryDecisions()}
              className="rounded-xl bg-indigo-600 px-3 py-2 disabled:opacity-50">Carry {comparison.carryCount} decisions</button>
          </div> : null}
        </div>
      ) : null}
      {importNotice ? <p role="status" className="mt-3 text-sm text-emerald-300">{importNotice}</p> : null}
      {backupPath ? <p className="mt-3 break-all text-xs text-emerald-300">Original backup: {backupPath}</p> : null}
      {warnings.length ? <div className="mt-3 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-200">{warnings.join(" ")}</div> : null}
    </section>
  );
}

function AccountList({ title, rows }: { title: string; rows: FollowerRow[] }) {
  return <details><summary className="cursor-pointer">{title} ({rows.length})</summary>
    <ul className="mt-2 max-h-40 overflow-auto text-xs text-slate-300">{rows.map((row) => <li key={row.index} className="py-1 break-all">{row.handle}</li>)}</ul>
  </details>;
}
