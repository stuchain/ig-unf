import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ExternalLink, SkipForward, UserCheck, UserMinus, VolumeX } from "lucide-react";
import { accountsToDo, filterAccounts, type DecisionFilter, type SortOrder } from "../../shared/lists";
import { profileUrl } from "../../shared/instagram";
import type { Account } from "../../shared/types";
import { listTitle, useStore } from "../state/useStore";
import { InstagramPane } from "./InstagramPane";
import { Button, formatDate, Key, selectClass } from "./ui";

export const decisionLabel = (account: Account) =>
  !account.decision ? "" : account.decision === "keep" ? "Keep" : account.decision === "mute" ? "Mute" : account.pending ? "Cancel request" : "Unfollow";

export function ReviewView() {
  const { current, accounts, browser, openProfile } = useStore();
  const account = current ? accounts[current] : undefined;
  return <div className="flex min-h-0 flex-1">
    <QueueList />
    <div className="flex min-w-0 flex-1 flex-col">
      {account ? <>
        <AccountBar account={account} />
        <div className="min-h-0 flex-1">
          {browser === "embedded" ? <InstagramPane url={profileUrl(account.username)} /> : <div className="grid h-full place-items-center p-8 text-center">
            <div className="space-y-4"><p>@{account.username} is open in your browser.</p><Button onClick={() => void openProfile()}><ExternalLink size={16} />Open again</Button></div>
          </div>}
        </div>
      </> : <Finished />}
    </div>
  </div>;
}

function QueueList() {
  const { queue, queueNames, accounts, current, sort, setSort, select } = useStore();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<DecisionFilter>("all");
  const currentItem = useRef<HTMLButtonElement>(null);
  const members = useMemo(() => queueNames.flatMap((name) => accounts[name] ?? []), [queueNames, accounts]);
  const visible = useMemo(() => filterAccounts(members, query, filter), [members, query, filter]);
  const handled = queue === "todo" ? members.length - accountsToDo(members).length : members.filter((a) => a.decision).length;
  useEffect(() => { currentItem.current?.scrollIntoView({ block: "nearest" }); }, [current]);

  return <aside className="flex w-72 shrink-0 flex-col border-r border-white/10">
    <div className="space-y-3 border-b border-white/10 p-4">
      <h1 className="font-semibold">{listTitle(queue)}</h1>
      <div>
        <div role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={members.length} aria-valuenow={handled} className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full bg-accent" style={{ width: `${members.length ? (handled / members.length) * 100 : 0}%` }} />
        </div>
        <p className="mt-1.5 text-xs text-slate-400">{handled} of {members.length} {queue === "todo" ? "finished" : "decided"}</p>
      </div>
      <input aria-label="Search accounts" placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} className={`${selectClass} w-full`} />
      <div className="flex gap-2">
        <select aria-label="Show" value={filter} onChange={(event) => setFilter(event.target.value as DecisionFilter)} className={`${selectClass} min-w-0 flex-1`}>
          <option value="all">All</option>{queue === "todo" ? null : <option value="undecided">Undecided</option>}
          <option value="keep">Keep</option><option value="remove">Unfollow</option><option value="mute">Mute</option>
        </select>
        <select aria-label="Order" value={sort} onChange={(event) => setSort(event.target.value as SortOrder)} className={`${selectClass} min-w-0 flex-1`}>
          <option value="oldest">Oldest first</option><option value="newest">Newest first</option><option value="name">A to Z</option>
        </select>
      </div>
    </div>
    <ul className="min-h-0 flex-1 overflow-auto p-2">
      {visible.map((a) => <li key={a.username} style={{ contentVisibility: "auto", containIntrinsicSize: "auto 34px" }}>
        <button type="button" ref={a.username === current ? currentItem : undefined} aria-current={a.username === current || undefined} onClick={() => select(a.username)}
          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${a.username === current ? "bg-accent/15 text-accent" : "hover:bg-white/5"}`}>
          <span className="truncate">{a.username}</span>
          <span className="shrink-0 text-xs text-slate-400">{decisionLabel(a)}{a.done ? " ✓" : ""}</span>
        </button>
      </li>)}
      {visible.length ? null : <li className="p-3 text-sm text-slate-400">No accounts match.</li>}
    </ul>
  </aside>;
}

function AccountBar({ account }: { account: Account }) {
  const { queue, busy, confirming, browser, decide, finish, skip, setDone, openProfile } = useStore();
  const removeLabel = account.pending ? "Cancel request" : "Unfollow";
  const facts = [
    account.following ? (account.followedAt ? `Followed ${formatDate(account.followedAt)}` : "You follow them") : "",
    account.pending ? (account.requestedAt ? `Requested ${formatDate(account.requestedAt)}` : "Request pending") : "",
    account.follower ? "Follows you" : "Doesn't follow you",
    account.note ? `Note: ${account.note}` : ""
  ].filter(Boolean);
  return <div className="border-b border-white/10 bg-surface px-4 py-3">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h2 className="flex flex-wrap items-center gap-2 break-all text-lg font-semibold">@{account.username}
          {account.closeFriend ? <Badge>Close friend</Badge> : null}{account.favorite ? <Badge>Favourite</Badge> : null}
        </h2>
        <p className="text-sm text-slate-400">{facts.join(" · ")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {queue === "todo" ? <>
          <Button look="primary" disabled={busy || account.done} onClick={() => void finish()}><Check size={16} />Done <Key>D</Key></Button>
          <Button disabled={busy} onClick={() => void decide("keep")}><UserCheck size={16} />Keep instead <Key>K</Key></Button>
        </> : <>
          <Button look="keep" disabled={busy} aria-pressed={account.decision === "keep"} onClick={() => void decide("keep")}><UserCheck size={16} />Keep <Key>K</Key></Button>
          <Button look="remove" disabled={busy} aria-pressed={account.decision === "remove"} onClick={() => void decide("remove")}><UserMinus size={16} />{removeLabel} <Key>R</Key></Button>
          {account.pending ? null : <Button look="mute" disabled={busy} aria-pressed={account.decision === "mute"} onClick={() => void decide("mute")}><VolumeX size={16} />Mute <Key>M</Key></Button>}
        </>}
        <Button disabled={busy} onClick={skip}><SkipForward size={16} />Skip <Key>S</Key></Button>
        {browser === "embedded" ? <Button look="quiet" aria-label="Open in your browser" title="Open in your browser" onClick={() => void openProfile()}><ExternalLink size={16} /></Button> : null}
      </div>
    </div>
    {queue === "todo" ? <p className="mt-2 text-sm text-slate-300">To do on Instagram: <b>{decisionLabel(account)}</b>. The app doesn't click anything there for you.</p> : null}
    {confirming === account.username ? <p role="alert" className="mt-2 text-sm text-amber-200">
      This is a {account.closeFriend ? "close friend" : "favourite"}. Press {removeLabel} again if you are sure.
    </p> : null}
    {account.decision && queue !== "todo" ? <label className="mt-2 flex w-fit items-center gap-2 text-sm text-slate-300">
      <input type="checkbox" checked={Boolean(account.done)} disabled={busy} onChange={(event) => void setDone(account.username, event.target.checked)} />
      {decisionLabel(account)}: done on Instagram
    </label> : null}
  </div>;
}

function Badge({ children }: { children: string }) {
  return <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-xs font-medium text-amber-200">{children}</span>;
}

function Finished() {
  const { queue, accounts, openQueue, show } = useStore();
  const todo = accountsToDo(Object.values(accounts)).length;
  return <div className="grid flex-1 place-items-center p-8 text-center">
    <div className="space-y-4">
      <h2 className="text-xl font-semibold">{queue === "todo" ? "Nothing left to do on Instagram" : "Everyone in this list has a decision"}</h2>
      <div className="flex justify-center gap-2">
        {queue !== "todo" && todo ? <Button look="primary" onClick={() => openQueue("todo")}>Go through the {todo} to do on Instagram</Button> : null}
        <Button onClick={() => show("lists")}>Back to lists</Button>
      </div>
    </div>
  </div>;
}
