import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ExternalLink, EyeOff, SkipForward, UserCheck, UserMinus, Users, UserX, VolumeX } from "lucide-react";
import { accountsToDo, filterAccounts, isUnavailable, openSuggestions, type DecisionFilter, type SortOrder } from "../../shared/lists";
import { followersUrl, isDeletedAccount, profileUrl } from "../../shared/instagram";
import type { Account } from "../../shared/types";
import { listTitle, useStore } from "../state/useStore";
import { InstagramPane } from "./InstagramPane";
import { Button, formatDate, Key, selectClass } from "./ui";

export const decisionLabel = (account: Account) =>
  !account.decision ? "" : account.decision === "keep" ? "Keep" : account.decision === "mute" ? "Mute" : `${account.pending ? "Cancel request" : "Unfollow"}${account.removeFollower ? " + remove" : ""}`;

export function ReviewView() {
  const { current, accounts, browser, lastImport, showingFollowers, openProfile } = useStore();
  const account = current ? accounts[current] : undefined;
  return <div className="flex min-h-0 flex-1">
    <QueueList />
    <div className="flex min-w-0 flex-1 flex-col">
      {account ? <>
        <AccountBar account={account} />
        <div className="min-h-0 flex-1">
          {browser === "embedded" ? <InstagramPane url={showingFollowers ? followersUrl(lastImport?.owner) : profileUrl(account.username)} /> : <div className="grid h-full place-items-center p-8 text-center">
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
  const summary = queue === "unavailable" ? `${members.filter(isUnavailable).length} accounts` : undefined;
  const handled = queue === "todo" ? members.length - accountsToDo(members).length : members.filter((a) => a.decision || isUnavailable(a)).length;
  useEffect(() => { currentItem.current?.scrollIntoView({ block: "nearest" }); }, [current]);

  return <aside className="flex w-72 shrink-0 flex-col border-r border-white/10">
    <div className="space-y-3 border-b border-white/10 p-4">
      <h1 className="font-semibold">{listTitle(queue)}</h1>
      {summary ? <p className="text-xs text-slate-400">{summary}</p> : <div>
        <div role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={members.length} aria-valuenow={handled} className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full bg-accent" style={{ width: `${members.length ? (handled / members.length) * 100 : 0}%` }} />
        </div>
        <p className="mt-1.5 text-xs text-slate-400">{handled} of {members.length} {queue === "todo" ? "finished" : "handled"}</p>
      </div>}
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
          <span className="shrink-0 text-xs text-slate-400">{queue !== "unavailable" && isUnavailable(a) ? "Not available" : `${decisionLabel(a)}${a.done ? " ✓" : ""}`}</span>
        </button>
      </li>)}
      {visible.length ? null : <li className="p-3 text-sm text-slate-400">No accounts match.</li>}
    </ul>
  </aside>;
}

function AccountBar({ account }: { account: Account }) {
  const { queue, busy, confirming, browser, decide, finish, skip, setDone, setUnavailable, openProfile, acceptSuggestion } = useStore();
  const suggestion = openSuggestions(useStore((s) => s.suggestions), { [account.username]: account }).find((s) => s.username === account.username);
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
        {queue === "unavailable" ? (account.unavailableSince ? <Button disabled={busy} onClick={() => void setUnavailable(false)}><Check size={16} />It opens again</Button> : null) : queue === "todo" ? <>
          <Button look="primary" disabled={busy || account.done} onClick={() => void finish()}><Check size={16} />Done <Key>D</Key></Button>
          <Button disabled={busy} onClick={() => void decide("keep")}><UserCheck size={16} />Keep instead <Key>K</Key></Button>
        </> : <>
          <Button look="keep" disabled={busy} aria-pressed={account.decision === "keep"} onClick={() => void decide("keep")}><UserCheck size={16} />Keep <Key>K</Key></Button>
          <Button look="remove" disabled={busy} aria-pressed={account.decision === "remove" && !account.removeFollower} onClick={() => void decide("remove")}><UserMinus size={16} />{removeLabel} <Key>R</Key></Button>
          {account.follower ? <Button look="remove" disabled={busy} aria-pressed={Boolean(account.removeFollower)} title="Also remove them from your followers" onClick={() => void decide("remove", true)}><UserX size={16} />{removeLabel} + remove follower <Key>F</Key></Button> : null}
          {account.pending ? null : <Button look="mute" disabled={busy} aria-pressed={account.decision === "mute"} onClick={() => void decide("mute")}><VolumeX size={16} />Mute <Key>M</Key></Button>}
        </>}
        <Button disabled={busy} onClick={skip}><SkipForward size={16} />Skip <Key>S</Key></Button>
        {queue === "unavailable" ? null : <Button look="quiet" disabled={busy} title="Instagram says this page isn't available" onClick={() => void setUnavailable(true)}><EyeOff size={16} />Not available <Key>X</Key></Button>}
        {browser === "embedded" ? <Button look="quiet" aria-label="Open in your browser" title="Open in your browser" onClick={() => void openProfile()}><ExternalLink size={16} /></Button> : null}
      </div>
    </div>
    {queue === "todo" ? <Steps account={account} /> : null}
    {suggestion && queue !== "todo" ? <div className="mt-2 flex flex-wrap items-center gap-3 rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-sm">
      <p className="min-w-0 flex-1"><b>Claude suggests: {decisionLabel({ ...account, decision: suggestion.decision })}.</b> {suggestion.reason}</p>
      <Button look="primary" disabled={busy} onClick={() => void acceptSuggestion()}><Check size={16} />Approve <Key>A</Key></Button>
    </div> : null}
    {confirming === account.username ? <p role="alert" className="mt-2 text-sm text-amber-200">
      This is a {account.closeFriend ? "close friend" : "favourite"}. Press the same button again if you are sure.
    </p> : null}
    {queue === "unavailable" ? <p className="mt-2 text-sm text-slate-300">
      {isDeletedAccount(account.username) ? "Instagram lists this account as deleted." : "Instagram didn't show this profile. It may be deleted, deactivated or suspended, or it blocked you."}
      {" "}There is no page to unfollow from. If it comes back, you can decide on it again.
    </p> : null}
    {account.decision && queue !== "todo" && queue !== "unavailable" ? <label className="mt-2 flex w-fit items-center gap-2 text-sm text-slate-300">
      <input type="checkbox" checked={Boolean(account.done)} disabled={busy} onChange={(event) => void setDone(account.username, event.target.checked)} />
      {decisionLabel(account)}: done on Instagram
    </label> : null}
  </div>;
}

/** What to do on Instagram for this decision. The app doesn't click anything there. */
function Steps({ account }: { account: Account }) {
  const { busy, showingFollowers, decide, openFollowers, showProfile } = useStore();
  const { following, pending, follower, removeFollower } = account;
  if (account.decision !== "remove" || !follower) {
    return <p className="mt-2 text-sm text-slate-300">To do on Instagram: <b>{decisionLabel(account)}</b>. The app doesn't click anything there for you.</p>;
  }
  if (!removeFollower) {
    return <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-300">
      <p>To do on Instagram: <b>{decisionLabel(account)}</b>. They follow you too.</p>
      <Button disabled={busy} onClick={() => void decide("remove", true)}><UserX size={16} />Remove as follower too <Key>F</Key></Button>
    </div>;
  }
  return <div className="mt-2 space-y-2 text-sm text-slate-300">
    <p>To do on Instagram, then press Done:</p>
    <ol className="list-inside list-decimal space-y-1">
      {following || pending ? <li><b>{pending ? "Cancel the request" : "Unfollow"}</b> on their profile.</li> : null}
      <li><b>Remove them as a follower:</b> open your followers, paste the name into the search box and click Remove.</li>
    </ol>
    <div className="flex gap-2">
      <Button disabled={busy} onClick={() => void openFollowers()}><Users size={16} />Copy name and open my followers</Button>
      {showingFollowers ? <Button look="quiet" onClick={showProfile}>Back to their profile</Button> : null}
    </div>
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
      <h2 className="text-xl font-semibold">{queue === "todo" ? "Nothing left to do on Instagram" : queue === "unavailable" ? "No unavailable profiles left" : "Everyone in this list is handled"}</h2>
      <div className="flex justify-center gap-2">
        {queue !== "todo" && todo ? <Button look="primary" onClick={() => openQueue("todo")}>Go through the {todo} to do on Instagram</Button> : null}
        <Button onClick={() => show("lists")}>Back to lists</Button>
      </div>
    </div>
  </div>;
}
