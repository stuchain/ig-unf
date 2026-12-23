import { Download, FileSpreadsheet, FolderOpen, Plug } from "lucide-react";
import { accountsInList, LISTS, openSuggestions } from "../../shared/lists";
import { useStore } from "../state/useStore";
import { Button, formatDate } from "./ui";
import { AboutVersion } from "./Updates";

export function ListsView() {
  const { lastImport } = useStore();
  return <div className="mx-auto w-full max-w-4xl space-y-8 overflow-auto px-6 py-8">
    <DownloadOfferBanner />
    {lastImport ? <><Suggestions /><Lists /><Changes /><ImportAgain /></> : <Welcome />}
    <ExcelActions />
    <ClaudeConnection />
    <AboutVersion />
  </div>;
}

function DownloadOfferBanner() {
  const { offer, busy, previewExport, dismissOffer } = useStore();
  if (!offer) return null;
  return <section role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent/10 p-4">
    <div className="min-w-0">
      <h2 className="font-semibold">Instagram export found in your Downloads</h2>
      <p className="break-all text-sm text-slate-300">{offer.fileName}, downloaded {formatDate(offer.modifiedAt)}</p>
    </div>
    <div className="flex gap-2">
      <Button look="quiet" disabled={busy} onClick={() => void dismissOffer()}>Not this one</Button>
      <Button look="primary" disabled={busy} onClick={() => void previewExport(offer.path)}>Import this</Button>
    </div>
  </section>;
}

function ImportButtons() {
  const { busy, getExport, pickExport } = useStore();
  return <div className="flex flex-wrap gap-2">
    <Button look="primary" disabled={busy} onClick={() => void getExport()}><Download size={16} />Get my list from Instagram</Button>
    <Button disabled={busy} onClick={() => void pickExport()}><FolderOpen size={16} />Choose the zip file</Button>
  </div>;
}

function Welcome() {
  return <section className="space-y-5">
    <h1 className="text-2xl font-semibold">Bring in your Instagram lists</h1>
    <ol className="list-decimal space-y-2 pl-5 text-slate-300">
      <li>Ask Instagram for an export of your followers and following. The app opens the right page and shows what to pick.</li>
      <li>Download the zip when Instagram says it is ready. That can take a while, and you can close the app until then.</li>
      <li>The app finds the zip in your Downloads folder. You can also drop it anywhere on this window.</li>
    </ol>
    <ImportButtons />
  </section>;
}

function Lists() {
  const { accounts, lastImport, lastList, openQueue } = useStore();
  const all = Object.values(accounts);
  const lists = LISTS.map((list) => {
    const members = accountsInList(list.id, all, lastImport);
    return { ...list, total: members.length, left: list.id === "unavailable" ? 0 : members.filter((a) => !a.decision).length };
  });
  const unfinished = lists.find((list) => list.id === lastList && list.left > 0);
  return <section>
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold">Your lists</h1>
        <p className="mt-1 text-sm text-slate-400">
          Following {lastImport!.counts.following.toLocaleString()}, followers {lastImport!.counts.followers.toLocaleString()}, from your export of {formatDate(lastImport!.exportedAt ?? lastImport!.importedAt)}
        </p>
      </div>
      {unfinished ? <Button look="primary" onClick={() => openQueue(unfinished.id)}>Continue: {unfinished.title}, {unfinished.left} left</Button> : null}
    </div>
    <ul className="divide-y divide-white/10 rounded-xl border border-white/10 bg-surface">
      {lists.map((list) => <li key={list.id} className="flex items-center gap-4 p-4">
        <div className="w-20 text-right text-2xl font-semibold tabular-nums">{list.total.toLocaleString()}</div>
        <div className="min-w-0 flex-1">
          <h2 className="font-medium">{list.title}</h2>
          <p className="text-sm text-slate-400">{list.description}</p>
        </div>
        <p className="text-sm text-slate-400">{!list.total || list.id === "unavailable" ? "" : list.left ? `${list.left.toLocaleString()} undecided` : "All decided"}</p>
        <Button disabled={!list.total} aria-label={`Review: ${list.title}`} onClick={() => openQueue(list.id)}>{list.id === "unavailable" ? "Look" : "Review"}</Button>
      </li>)}
    </ul>
  </section>;
}

function Changes() {
  const changes = useStore((s) => s.lastImport?.changes);
  if (!changes) return null;
  const groups = [
    { title: "New followers", names: changes.newFollowers },
    { title: "No longer follow you", names: changes.lostFollowers },
    { title: "You started following", names: changes.newFollowing },
    { title: "You no longer follow", names: changes.noLongerFollowing }
  ];
  return <section>
    <h2 className="mb-2 text-lg font-semibold">Since your previous export</h2>
    <p className="mb-3 text-sm text-slate-400">Someone who changed their username shows up as one person gone and one new.</p>
    <div className="grid gap-3 sm:grid-cols-2">{groups.map(({ title, names }) => <details key={title} className="rounded-xl border border-white/10 bg-surface p-3">
      <summary className="cursor-pointer text-sm">{title} ({names.length})</summary>
      <ul className="mt-2 max-h-48 overflow-auto text-sm text-slate-300">{names.map((name) => <li key={name} className="break-all py-0.5">@{name}</li>)}</ul>
    </details>)}</div>
  </section>;
}

function ImportAgain() {
  return <section>
    <h2 className="mb-1 text-lg font-semibold">Update your lists</h2>
    <p className="mb-3 text-sm text-slate-400">Import a new export the same way. Your decisions are kept, and unfollows you have finished are ticked off.</p>
    <ImportButtons />
  </section>;
}

function ExcelActions() {
  const { busy, lastImport, earlierWorkbook, pickWorkbook, openEarlierWorkbook, exportWorkbook } = useStore();
  return <section className="border-t border-white/10 pt-6">
    <h2 className="mb-1 text-lg font-semibold">Excel</h2>
    <p className="mb-3 text-sm text-slate-400">Bring in decisions from an earlier Excel file, or save everything to a new one.</p>
    <div className="flex flex-wrap gap-2">
      {earlierWorkbook ? <Button disabled={busy} title={earlierWorkbook} onClick={() => void openEarlierWorkbook()}><FileSpreadsheet size={16} />Use the file from the previous version</Button> : null}
      <Button disabled={busy} onClick={() => void pickWorkbook()}><FileSpreadsheet size={16} />Bring in decisions</Button>
      <Button disabled={busy || !lastImport} onClick={() => void exportWorkbook()}><FileSpreadsheet size={16} />Export to Excel</Button>
    </div>
  </section>;
}

function Suggestions() {
  const { suggestions, accounts, busy, openQueue, clearSuggestions } = useStore();
  const count = openSuggestions(suggestions, accounts).length;
  if (!count) return null;
  return <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent/10 p-4">
    <div>
      <h2 className="font-semibold">Suggested by Claude: {count} {count === 1 ? "account" : "accounts"}</h2>
      <p className="text-sm text-slate-300">Nothing is decided until you approve it.</p>
    </div>
    <div className="flex gap-2">
      <Button look="quiet" disabled={busy} onClick={() => void clearSuggestions()}>Clear all</Button>
      <Button look="primary" onClick={() => openQueue("suggested")}>Review suggestions</Button>
    </div>
  </section>;
}

function ClaudeConnection() {
  const { busy, lastImport, connectClaude } = useStore();
  return <section className="border-t border-white/10 pt-6">
    <h2 className="mb-1 text-lg font-semibold">Claude</h2>
    <p className="mb-3 text-sm text-slate-400">
      Let the Claude desktop app read your lists and suggest who to unfollow. You approve each suggestion here. What it reads (usernames, dates, your decisions and notes) is sent to Claude.
    </p>
    <Button disabled={busy || !lastImport} onClick={() => void connectClaude()}><Plug size={16} />Connect Claude</Button>
  </section>;
}
