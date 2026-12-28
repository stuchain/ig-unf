import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { changeGroups } from "../../shared/history";
import type { HistoryChanges, HistoryEntry } from "../../shared/types";
import { inTurn } from "../motion";
import { useStore } from "../state/useStore";
import { HistoryChart } from "./HistoryChart";
import { formatDate } from "./ui";

export function HistoryView() {
  const history = useStore((s) => s.history);
  const [active, setActive] = useState<number | null>(null);
  const chart = { entries: history, active, onActive: setActive };
  return <div className="min-h-0 flex-1 overflow-auto">
    <div className="appear mx-auto w-full max-w-5xl space-y-12 px-8 pb-10 pt-6">
      <div>
        <h1 className="text-5xl font-semibold leading-none tracking-tighter">Your history</h1>
        <p className="mt-3 text-soft">{history.length > 1 ? "Who came and went between your exports. Someone who changed their username shows up as one person gone and one new."
          : "This is your first export. Import another one later, and you see here how your lists change and who came and went."}</p>
      </div>
      {history.length > 1 ? <div className="grid gap-x-12 gap-y-10 md:grid-cols-2">
        <HistoryChart title="Followers" valueOf={(entry) => entry.followers} {...chart} />
        <HistoryChart title="You follow" valueOf={(entry) => entry.following} {...chart} />
      </div> : null}
      <section>
        <h2 className="mb-3 text-xl font-semibold tracking-tight">Your exports</h2>
        <ul className="space-y-3">
          {history.map((entry, i) => <li key={entry.date} className="rise" style={inTurn(history.length - 1 - i)}
            onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}>
            <Entry entry={entry} />
          </li>).reverse()}
        </ul>
      </section>
    </div>
  </div>;
}

function Entry({ entry }: { entry: HistoryEntry }) {
  const { changes } = entry;
  // There can be thousands of names, so they are only added once you ask for them.
  const [opened, setOpened] = useState(false);
  const groups = changes ? changeGroups(changes).filter(({ names }) => names.length) : [];
  const line = <>
    <span className="w-32 shrink-0 font-semibold">{formatDate(entry.date)}</span>
    <span className="min-w-0 flex-1 basis-56">{changes ? summary(changes) : "Start of your history"}</span>
    <span className="shrink-0 text-soft tabular-nums">{entry.followers.toLocaleString()} followers, {entry.following.toLocaleString()} following</span>
  </>;
  const row = "flex flex-wrap items-center gap-x-6 gap-y-1 text-sm";
  if (!groups.length) return <div className={`${row} rounded-3xl bg-fog py-4 pl-6 pr-16`}>{line}</div>;
  return <details className="group rounded-3xl bg-fog" onToggle={(event) => { if (event.currentTarget.open) setOpened(true); }}>
    <summary className={`${row} relative cursor-pointer list-none rounded-3xl py-4 pl-6 pr-16`}>
      {line}
      <ChevronDown aria-hidden size={18} className="turn absolute right-6 top-4 group-open:rotate-180" />
    </summary>
    {opened ? <div className="grid gap-x-8 gap-y-5 px-6 pb-5 pt-1 sm:grid-cols-2">{groups.map(({ title, names }) => <div key={title}>
      <h3 className="text-sm font-semibold">{title} ({names.length.toLocaleString()})</h3>
      <ul className="mt-1 max-h-48 overflow-auto text-sm">{names.map((name) => <li key={name} className="break-all py-0.5">@{name}</li>)}</ul>
    </div>)}</div> : null}
  </details>;
}

function summary({ newFollowers, lostFollowers, newFollowing, noLongerFollowing }: HistoryChanges): string {
  if (newFollowers.length || lostFollowers.length) return `${newFollowers.length.toLocaleString()} joined, ${lostFollowers.length.toLocaleString()} left`;
  return newFollowing.length || noLongerFollowing.length ? "Same followers" : "Nothing changed";
}
