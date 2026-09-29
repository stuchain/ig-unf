import { useState } from "react";
import { useRunnerStore } from "../state/useRunnerStore";
import { filterAccounts } from "../../shared/filterAccounts";

const PAGE_SIZE = 50;
export function FollowerPreviewTable() {
  const { session, loading, selectAccount, setDone } = useRunnerStore();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(0);
  const rows = filterAccounts(session?.rows ?? [], query, filter);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const visiblePage = Math.min(page, pages - 1);
  return (
    <section className="glass rounded-2xl p-5">
      <h2 className="mb-3 text-lg font-semibold">Accounts</h2>
      <div className="mb-3 flex flex-wrap gap-2">
        <input aria-label="Search accounts" placeholder="Search username or profile URL" value={query}
          onChange={(event) => { setQuery(event.target.value); setPage(0); }}
          className="min-w-0 flex-1 rounded-xl border border-white/20 bg-slate-900 px-3 py-2 text-sm" />
        <select aria-label="Filter accounts" value={filter} onChange={(event) => { setFilter(event.target.value); setPage(0); }}
          className="rounded-xl border border-white/20 bg-slate-900 px-3 py-2 text-sm">
          <option value="all">All accounts</option><option value="pending">Undecided</option>
          <option value="keep">Keep</option><option value="remove">Remove / unfollow</option><option value="mute">Mute</option>
          <option value="prior">Other decisions</option><option value="todo">Actions to complete</option><option value="done">Done</option>
        </select>
      </div>
      <p className="mb-2 text-xs text-slate-400">{rows.length} matching accounts. Select an account to open or revisit it.</p>
      <div className="max-h-[360px] overflow-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-slate-400"><tr><th className="pb-2">#</th><th>Account</th><th>Decision</th><th>Done</th></tr></thead>
          <tbody>{rows.slice(visiblePage * PAGE_SIZE, (visiblePage + 1) * PAGE_SIZE).map((row) => <tr key={row.index}
            className={`border-t border-white/5 ${row.index === session?.currentIndex ? "bg-accent/10" : ""}`}>
            <td className="py-2 pr-2">{row.index + 1}</td>
            <td className="py-2 pr-2 break-all"><button type="button" disabled={loading} onClick={() => void selectAccount(row.index)}
              aria-current={row.index === session?.currentIndex ? "true" : undefined} className="text-left text-accent underline decoration-accent/40 disabled:opacity-50">{row.handle}</button></td>
            <td className="py-2 pr-2">{row.decisionText || (row.status === "in_progress" ? "Reviewing" : "Undecided")}</td>
            <td className="py-2"><input type="checkbox" aria-label={`Done for ${row.handle}`} checked={Boolean(row.done)}
              disabled={loading || !["keep", "remove", "mute"].includes(row.status)} onChange={(event) => void setDone(row.index, event.target.checked)} /></td>
          </tr>)}</tbody>
        </table>
        {!rows.length ? <p className="py-4 text-sm text-slate-400">{session ? "No accounts match your filters." : "Start a run to review accounts."}</p> : null}
      </div>
      <div className="mt-3 flex items-center justify-between text-xs">
        <button type="button" disabled={visiblePage === 0} onClick={() => setPage(visiblePage - 1)} className="rounded-lg bg-slate-700 px-3 py-2 disabled:opacity-40">Previous</button>
        <span>Page {visiblePage + 1} of {pages}</span>
        <button type="button" disabled={visiblePage + 1 >= pages} onClick={() => setPage(visiblePage + 1)} className="rounded-lg bg-slate-700 px-3 py-2 disabled:opacity-40">Next</button>
      </div>
    </section>
  );
}
