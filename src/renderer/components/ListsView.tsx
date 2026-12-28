import { Download, FileSpreadsheet, FolderOpen, Plug } from "lucide-react";
import { accountsInList, accountsToAskAgain, isUndecided, isWaiting, LISTS, openSuggestions } from "../../shared/lists";
import { inTurn, useCountUp } from "../motion";
import type { Theme } from "../../shared/types";
import { useStore } from "../state/useStore";
import { ListDots } from "./Dots";
import { MotionSlider } from "./MotionSlider";
import { Button, formatDate, selectClass } from "./ui";
import { AboutVersion } from "./Updates";

export function ListsView() {
  const { lastImport } = useStore();
  return <div className="min-h-0 flex-1 overflow-auto">
    <div className="appear mx-auto w-full max-w-5xl space-y-12 px-8 pb-10 pt-6">
      <DownloadOfferBanner />
      {lastImport ? <><AskAgain /><Suggestions /><Lists /><Changes /></> : <Welcome />}
      <div className="grid gap-x-12 gap-y-10 md:grid-cols-2">
        {lastImport ? <ImportAgain /> : null}
        <ExcelActions />
        <ClaudeConnection />
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-x-12 gap-y-4 text-sm text-soft"><AboutVersion /><div className="flex flex-wrap items-center gap-x-10 gap-y-4"><MotionSlider /><Appearance /></div></footer>
    </div>
  </div>;
}

function Appearance() {
  const { theme, busy, setTheme } = useStore();
  return <label className="flex items-center gap-2">Appearance
    <select value={theme} disabled={busy} onChange={(event) => void setTheme(event.target.value as Theme, event.target)} className={`${selectClass} text-ink`}>
      <option value="system">Same as computer</option><option value="light">Light</option><option value="dark">Dark</option>
    </select>
  </label>;
}

function DownloadOfferBanner() {
  const { offer, busy, previewExport, dismissOffer } = useStore();
  if (!offer) return null;
  return <section role="status" className="rise flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-fog px-6 py-5">
    <div className="min-w-0">
      <h2 className="text-lg font-semibold tracking-tight">Instagram export found in your Downloads</h2>
      <p className="break-all text-sm">{offer.fileName}, downloaded {formatDate(offer.modifiedAt)}</p>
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
  return <section className="space-y-7 pt-6">
    <h1 className="text-5xl font-semibold leading-none tracking-tighter">Bring in your Instagram lists</h1>
    <ol className="max-w-2xl list-decimal space-y-2 pl-5">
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
    return { ...list, total: members.length, left: list.id === "unavailable" ? 0 : members.filter((a) => isUndecided(a)).length, later: members.filter((a) => isWaiting(a)).length };
  });
  const unfinished = lists.find((list) => list.id === lastList && list.left > 0);
  return <section>
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
      <div>
        <h1 className="text-5xl font-semibold leading-none tracking-tighter">You follow {lastImport!.counts.following.toLocaleString()} people</h1>
        <p className="mt-3 text-soft">{lastImport!.counts.followers.toLocaleString()} follow you. From your export of {formatDate(lastImport!.exportedAt ?? lastImport!.importedAt)}.</p>
      </div>
      {unfinished ? <Button look="primary" className="px-6 py-3 text-base" onClick={() => openQueue(unfinished.id)}>Continue: {unfinished.title}, {unfinished.left.toLocaleString()} left</Button> : null}
    </div>
    <ul className="-mx-5">
      {lists.map((list, i) => <li key={list.id} className="rise" style={inTurn(i)}>
        <button type="button" disabled={!list.total} aria-label={`Review: ${list.title}`} aria-describedby={`about-${list.id}`} onClick={() => openQueue(list.id)}
          className="list-row flex w-full items-center gap-6 rounded-3xl px-5 py-4 text-left transition-colors enabled:hover:bg-fog disabled:opacity-50">
          <span className="w-16 shrink-0"><ListDots id={list.id} /></span>
          <span id={`about-${list.id}`} className="flex min-w-0 flex-1 items-center gap-6">
            <span className="min-w-0 flex-1">
              <span className="block text-xl font-semibold tracking-tight">{list.title}</span>
              <span className="block text-sm text-soft">{list.description}</span>
            </span>
            <span className="shrink-0 text-sm text-soft">{!list.total || list.id === "unavailable" ? "" : [list.left ? `${list.left.toLocaleString()} undecided` : "", list.later ? `${list.later.toLocaleString()} for later` : ""].filter(Boolean).join(", ") || "All decided"}</span>
            <span className="w-28 shrink-0 text-right text-4xl font-semibold tracking-tighter tabular-nums"><CountUp value={list.total} /></span>
          </span>
        </button>
      </li>)}
    </ul>
  </section>;
}

function CountUp({ value }: { value: number }) {
  return <>{useCountUp(value).toLocaleString()}</>;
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
    <h2 className="mb-1 text-xl font-semibold tracking-tight">Since your previous export</h2>
    <p className="mb-3 text-sm text-soft">Someone who changed their username shows up as one person gone and one new.</p>
    <div className="grid gap-3 sm:grid-cols-2">{groups.map(({ title, names }) => <details key={title} className="rounded-3xl bg-fog px-6 py-4">
      <summary className="cursor-pointer text-sm font-semibold">{title} ({names.length})</summary>
      <ul className="mt-2 max-h-48 overflow-auto text-sm">{names.map((name) => <li key={name} className="break-all py-0.5">@{name}</li>)}</ul>
    </details>)}</div>
  </section>;
}

function ImportAgain() {
  return <section>
    <h2 className="mb-1 text-xl font-semibold tracking-tight">Update your lists</h2>
    <p className="mb-3 text-sm text-soft">Import a new export the same way. Your decisions are kept, and unfollows you have finished are ticked off.</p>
    <ImportButtons />
  </section>;
}

function ExcelActions() {
  const { busy, lastImport, earlierWorkbook, pickWorkbook, openEarlierWorkbook, exportWorkbook } = useStore();
  return <section>
    <h2 className="mb-1 text-xl font-semibold tracking-tight">Excel</h2>
    <p className="mb-3 text-sm text-soft">Bring in decisions from an earlier Excel file, or save everything to a new one.</p>
    <div className="flex flex-wrap gap-2">
      {earlierWorkbook ? <Button disabled={busy} title={earlierWorkbook} onClick={() => void openEarlierWorkbook()}><FileSpreadsheet size={16} />Use the file from the previous version</Button> : null}
      <Button disabled={busy} onClick={() => void pickWorkbook()}><FileSpreadsheet size={16} />Bring in decisions</Button>
      <Button disabled={busy || !lastImport} onClick={() => void exportWorkbook()}><FileSpreadsheet size={16} />Export to Excel</Button>
    </div>
  </section>;
}

/** People you put off, now that their day has come. */
function AskAgain() {
  const { accounts, lastImport, openQueue } = useStore();
  const due = accountsToAskAgain(Object.values(accounts));
  if (!due.length) return null;
  const listsFrom = lastImport!.exportedAt ?? lastImport!.importedAt;
  // The app only knows who follows you from the export, and that may be from before the day they were put off to.
  const isOld = due.some((a) => a.askAgainAt! > listsFrom);
  return <section className="rise flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-fog px-6 py-5">
    <div>
      <h2 className="text-lg font-semibold tracking-tight">Time to decide about {due.length.toLocaleString()} {due.length === 1 ? "person" : "people"}</h2>
      <p className="text-sm">You put this off. They didn't follow you in your export of {formatDate(listsFrom)}.{isOld ? " Import a new one first to see if they do now." : ""}</p>
    </div>
    <Button look="primary" onClick={() => openQueue("askAgain")}>Review them</Button>
  </section>;
}

function Suggestions() {
  const { suggestions, accounts, busy, openQueue, clearSuggestions } = useStore();
  const count = openSuggestions(suggestions, accounts).length;
  if (!count) return null;
  return <section className="rise flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-fog px-6 py-5">
    <div>
      <h2 className="text-lg font-semibold tracking-tight">Suggested by Claude: {count} {count === 1 ? "account" : "accounts"}</h2>
      <p className="text-sm">Nothing is decided until you approve it.</p>
    </div>
    <div className="flex gap-2">
      <Button look="quiet" disabled={busy} onClick={() => void clearSuggestions()}>Clear all</Button>
      <Button look="primary" onClick={() => openQueue("suggested")}>Review suggestions</Button>
    </div>
  </section>;
}

function ClaudeConnection() {
  const { busy, lastImport, connectClaude } = useStore();
  return <section>
    <h2 className="mb-1 text-xl font-semibold tracking-tight">Claude</h2>
    <p className="mb-3 text-sm text-soft">
      Let the Claude desktop app read your lists and suggest who to unfollow. You approve each suggestion here. What it reads (usernames, dates, your decisions and notes) is sent to Claude.
    </p>
    <Button disabled={busy || !lastImport} onClick={() => void connectClaude()}><Plug size={16} />Connect Claude</Button>
  </section>;
}
