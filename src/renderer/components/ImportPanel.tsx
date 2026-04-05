import { FileUp } from "lucide-react";
import { useRunnerStore } from "../state/useRunnerStore";

export function ImportPanel() {
  const { xlsxPath, headers, usernameColIndex, warnings, pickXlsx, setUsernameColIndex } = useRunnerStore();

  return (
    <section className="glass rounded-2xl p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Workbook</h2>
        <button
          type="button"
          onClick={() => void pickXlsx()}
          className="inline-flex items-center gap-2 rounded-xl bg-accent/20 px-3 py-2 font-medium text-accent hover:bg-accent/30"
        >
          <FileUp size={16} />
          Select .xlsx
        </button>
      </div>
      <p className="text-sm text-slate-300 break-all">{xlsxPath || "No file selected."}</p>

      {headers.length > 0 ? (
        <label className="mt-4 block text-sm text-slate-300">
          <span className="mb-1 block text-xs uppercase tracking-wide text-slate-400">Username / profile column</span>
          <select
            value={usernameColIndex}
            onChange={(e) => setUsernameColIndex(Number(e.target.value))}
            className="mt-1 w-full rounded-xl border border-white/20 bg-slate-900 px-3 py-2"
          >
            {headers.map((h, i) => (
              <option key={`${h}-${i}`} value={i}>
                {h}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {warnings.length > 0 ? (
        <div className="mt-3 rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-200">
          {warnings.join(" | ")}
        </div>
      ) : null}
    </section>
  );
}
