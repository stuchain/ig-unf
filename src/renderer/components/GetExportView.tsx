import { ExternalLink } from "lucide-react";
import { EXPORT_PAGE_URL } from "../../shared/instagram";
import { useStore } from "../state/useStore";
import { InstagramPane } from "./InstagramPane";
import { Button } from "./ui";

export function GetExportView() {
  const { browser, show, getExport } = useStore();
  return <div className="flex min-h-0 flex-1">
    <div className="min-w-0 flex-1">
      {browser === "embedded" ? <InstagramPane url={EXPORT_PAGE_URL} /> : <div className="grid h-full place-items-center p-8 text-center">
        <div className="space-y-4"><p>The export page is open in your browser.</p><Button look="primary" onClick={() => void getExport()}><ExternalLink size={16} />Open again</Button></div>
      </div>}
    </div>
    <aside className="w-80 shrink-0 space-y-5 overflow-auto bg-fog px-6 py-5 text-sm">
      <h1 className="text-2xl font-semibold tracking-tight">What to pick on Instagram</h1>
      <ol className="list-decimal space-y-3 pl-5">
        <li>Log in if Instagram asks, then choose <b>Create export</b> and your profile.</li>
        <li>Choose <b>Export to device</b>.</li>
        <li>Under the information to include, clear everything and pick only <b>Followers and following</b>.</li>
        <li>Set the date range to <b>All time</b>. Any other range leaves people out.</li>
        <li>Start the export. HTML and JSON both work.</li>
        <li>Instagram tells you when it is ready. Come back to this page and download it.</li>
      </ol>
      <p className="text-soft">Instagram sometimes renames these options, so the wording may differ a little.</p>
      <Button look="primary" className="w-full" onClick={() => show("lists")}>Back to lists</Button>
    </aside>
  </div>;
}
