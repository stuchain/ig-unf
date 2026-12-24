import { useLeaving } from "../motion";
import { useStore } from "../state/useStore";
import { Button, Dialog, formatDate, selectClass, Warnings } from "./ui";

export function ExportPreviewDialog() {
  const { exportPreview, busy, confirmImport, cancelPreview } = useStore();
  const { shown: preview, leaving } = useLeaving(exportPreview);
  if (!preview) return null;
  const { counts, changes } = preview;
  return <Dialog title="Import this export?" leaving={leaving} onClose={cancelPreview}>
    <p className="break-all text-sm text-soft">{preview.fileName}{preview.exportedAt ? `, made ${formatDate(preview.exportedAt)}` : ""}</p>
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Count label="Following" value={counts.following} />
      <Count label="Followers" value={counts.followers} />
      <Count label="Don't follow back" value={counts.notFollowingBack} />
      <Count label="Pending" value={counts.pending} />
    </dl>
    {changes ? <p className="text-sm">
      Since your last import: {changes.newFollowers.length} new followers, {changes.lostFollowers.length} no longer follow you,{" "}
      {changes.completed.length} planned unfollows finished.
    </p> : null}
    <Warnings items={preview.warnings} />
    <p className="text-sm text-soft">Your earlier decisions are kept.</p>
    <div className="flex justify-end gap-2">
      <Button look="quiet" onClick={cancelPreview}>Cancel</Button>
      <Button look="primary" disabled={busy} onClick={() => void confirmImport()}>Import</Button>
    </div>
  </Dialog>;
}

export function WorkbookPreviewDialog() {
  const { workbookPreview, busy, chooseWorkbookColumn, applyWorkbook, cancelPreview } = useStore();
  const { shown: preview, leaving } = useLeaving(workbookPreview);
  if (!preview) return null;
  const count = preview.decisions - preview.alreadyDecided;
  return <Dialog title="Bring in decisions from Excel?" leaving={leaving} onClose={cancelPreview}>
    <p className="break-all text-sm text-soft">{preview.fileName}: {preview.accounts} accounts, {preview.decisions} with a decision</p>
    <label className="flex items-center gap-3 text-sm">Usernames are in
      <select className={selectClass} disabled={busy} value={preview.column} onChange={(event) => void chooseWorkbookColumn(Number(event.target.value))}>
        {preview.columns.map((name, i) => <option key={i} value={i}>{name}</option>)}
      </select>
    </label>
    <table className="w-full text-left text-sm">
      <thead className="text-soft"><tr><th className="py-1 font-normal">First accounts</th><th className="font-normal">Decision</th><th className="font-normal">Done</th></tr></thead>
      <tbody>{preview.sample.map((row) => <tr key={row.username} className="border-t border-line">
        <td className="break-all py-1.5">{row.username}</td><td>{row.decision ?? "None"}</td><td>{row.done ? "Yes" : "No"}</td>
      </tr>)}</tbody>
    </table>
    <Warnings items={preview.warnings} />
    <p className="text-sm text-soft">
      The Excel file is not changed.{preview.alreadyDecided ? ` ${preview.alreadyDecided} accounts already have a decision in the app, which is kept.` : ""}
    </p>
    <div className="flex justify-end gap-2">
      <Button look="quiet" onClick={cancelPreview}>Cancel</Button>
      <Button look="primary" disabled={busy || !count} onClick={() => void applyWorkbook()}>Bring in {count} decisions</Button>
    </div>
  </Dialog>;
}

function Count({ label, value }: { label: string; value: number }) {
  return <div className="flex flex-col-reverse"><dt className="text-xs text-soft">{label}</dt><dd className="text-3xl font-semibold tracking-tight tabular-nums">{value.toLocaleString()}</dd></div>;
}
