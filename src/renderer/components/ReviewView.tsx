import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ExternalLink } from "lucide-react";
import { accountsToDo, filterAccounts, isUnavailable, openSuggestions, type DecisionFilter, type SortOrder } from "../../shared/lists";
import { followersUrl, isDeletedAccount, profileUrl } from "../../shared/instagram";
import type { Account } from "../../shared/types";
import { listTitle, useStore } from "../state/useStore";
import { DecisionDot, KeepDot, UnfollowDot } from "./Dots";
import { InstagramPane } from "./InstagramPane";
import { Button, formatDate, Key, selectClass } from "./ui";

export const decisionLabel = (account: Account) =>
  !account.decision ? "" : account.decision === "keep" ? "Keep" : account.decision === "mute" ? "Mute" : `${account.pending ? "Cancel request" : "Unfollow"}${account.removeFollower ? " + remove" : ""}`;

const LIST_OPEN_KEY = "listOpen";

export function ReviewView() {
  const { current, accounts, browser, lastImport, showingFollowers, openProfile } = useStore();
  const [listOpen, setListOpen] = useState(() => localStorage.getItem(LIST_OPEN_KEY) === "yes");
  const account = current ? accounts[current] : undefined;
  const toggleList = () => { localStorage.setItem(LIST_OPEN_KEY, listOpen ? "no" : "yes"); setListOpen(!listOpen); };
  return <div className="flex min-h-0 flex-1 flex-col">
    <div className="space-y-3 px-6 pb-3 pt-2">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        {account ? <Person account={account} /> : <div />}
        <Progress listOpen={listOpen} toggleList={toggleList} />
      </div>
      {account ? <><PeopleStrip /><Notes account={account} /></> : null}
    </div>
    <div className="flex min-h-0 flex-1 border-t border-line">
      {listOpen ? <QueueList /> : null}
      <div className="flex min-w-0 flex-1 flex-col bg-fog">
        {account ? <>
          <div className="min-h-0 flex-1">
            {browser === "embedded" ? <InstagramPane url={showingFollowers ? followersUrl(lastImport?.owner) : profileUrl(account.username)} /> : <div className="grid h-full place-items-center p-8 text-center">
              <div className="space-y-4"><p>{account.username} is open in your browser.</p><Button look="primary" onClick={() => void openProfile()}><ExternalLink size={16} />Open again</Button></div>
            </div>}
          </div>
          <DecisionBar account={account} />
        </> : <Finished />}
      </div>
    </div>
  </div>;
}

/** Everyone in the queue, how far you are, and what this queue is. */
function useQueue() {
  const { queue, queueNames, accounts } = useStore();
  const members = useMemo(() => queueNames.flatMap((name) => accounts[name] ?? []), [queueNames, accounts]);
  const open = useMemo(() => new Set(queue === "todo" ? accountsToDo(members) : members.filter((a) => !a.decision && !isUnavailable(a))), [queue, members]);
  const handled = members.length - open.size;
  const progress = queue === "unavailable" ? `${members.filter(isUnavailable).length} accounts` : `${handled} of ${members.length} ${queue === "todo" ? "finished" : "handled"}`;
  return { queue, members, open, progress };
}

function Person({ account }: { account: Account }) {
  const facts = [
    account.following ? (account.followedAt ? `You followed them on ${formatDate(account.followedAt)}.` : "You follow them.") : "",
    account.pending ? (account.requestedAt ? `You asked to follow them on ${formatDate(account.requestedAt)}.` : "Your request is waiting.") : "",
    account.follower ? "They follow you." : "They don't follow you.",
    account.note ? `Note: ${account.note}` : ""
  ].filter(Boolean);
  return <div className="min-w-0 flex-1">
    <h1 className="flex flex-wrap items-center gap-x-3 break-all text-[clamp(28px,3.4vw,48px)] font-semibold leading-[1.1] tracking-tighter">{account.username}
      {account.closeFriend ? <Badge>Close friend</Badge> : null}{account.favorite ? <Badge>Favourite</Badge> : null}
    </h1>
    <p className="mt-1 text-soft">{facts.join(" ")}</p>
  </div>;
}

function Progress({ listOpen, toggleList }: { listOpen: boolean; toggleList: () => void }) {
  const { queue, progress } = useQueue();
  return <div className="flex items-center gap-4 text-right text-sm">
    <div><p className="font-semibold">{listTitle(queue)}</p><p className="text-soft">{progress}</p></div>
    <Button aria-expanded={listOpen} onClick={toggleList}>{listOpen ? "Hide list" : "Show list"}</Button>
  </div>;
}

/** Ticks to show at once. A longer queue shows the part around the current person. */
const STRIP_SIZE = 41;

/** One tick for each person: dark when handled, tall for the one on screen. The list offers the same by keyboard. */
function PeopleStrip() {
  const { current, select } = useStore();
  const { members, open } = useQueue();
  const position = Math.max(0, members.findIndex((a) => a.username === current));
  const start = Math.max(0, Math.min(position - Math.floor(STRIP_SIZE / 2), members.length - STRIP_SIZE));
  return <div aria-hidden className="flex gap-1">
    {members.slice(start, start + STRIP_SIZE).map((a) => <button key={a.username} type="button" tabIndex={-1} title={a.username} onClick={() => select(a.username)} className="group flex h-6 min-w-0 flex-1 items-center">
      <span className={`block w-full rounded-full ${a.username === current ? "h-4 bg-ink" : `h-1.5 group-hover:h-3 ${open.has(a) ? "bg-line" : "bg-ink"}`}`} />
    </button>)}
  </div>;
}

function QueueList() {
  const { queue, current, sort, setSort, select } = useStore();
  const { members } = useQueue();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<DecisionFilter>("all");
  const currentItem = useRef<HTMLButtonElement>(null);
  const visible = useMemo(() => filterAccounts(members, query, filter), [members, query, filter]);
  useEffect(() => { currentItem.current?.scrollIntoView({ block: "nearest" }); }, [current]);

  return <aside aria-label="People in this list" className="flex w-72 shrink-0 flex-col border-r border-line">
    <div className="space-y-2 px-4 py-3">
      <input aria-label="Search accounts" placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} className={`${selectClass} w-full px-4 placeholder:text-soft`} />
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
    <ul className="min-h-0 flex-1 overflow-auto px-3 pb-3">
      {visible.map((a) => <li key={a.username} style={{ contentVisibility: "auto", containIntrinsicSize: "auto 36px" }}>
        <button type="button" ref={a.username === current ? currentItem : undefined} aria-current={a.username === current || undefined} onClick={() => select(a.username)}
          className={`flex w-full items-center gap-2.5 rounded-full px-3 py-2 text-left text-sm ${a.username === current ? "bg-ink font-semibold text-white" : "hover:bg-fog"}`}>
          <span className="flex w-3 shrink-0 justify-center"><DecisionDot account={a} /></span>
          <span className="min-w-0 flex-1 truncate">{a.username}</span>
          <span className="shrink-0 text-xs opacity-70">{queue !== "unavailable" && isUnavailable(a) ? "Not available" : `${decisionLabel(a)}${a.done ? " ✓" : ""}`}</span>
        </button>
      </li>)}
      {visible.length ? null : <li className="p-3 text-sm text-soft">No accounts match.</li>}
    </ul>
  </aside>;
}

/** Below the profile rather than over it, so it never covers Instagram's own buttons. */
function DecisionBar({ account }: { account: Account }) {
  const { queue, busy, browser, decide, finish, skip, setUnavailable, openProfile } = useStore();
  const removeLabel = account.pending ? "Cancel request" : "Unfollow";
  const big = "px-6 py-3 text-base aria-pressed:outline aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-ink";
  const small = "px-3.5 py-3 aria-pressed:bg-fog aria-pressed:underline";
  return <div className="flex justify-center px-4 py-3">
    <div role="group" aria-label="Decide" className="flex flex-wrap items-center justify-center gap-1.5 rounded-[32px] bg-white p-2 shadow-lg shadow-black/10">
      {queue === "unavailable" ? (account.unavailableSince ? <Button look="primary" className={big} disabled={busy} onClick={() => void setUnavailable(false)}><Check size={16} />It opens again</Button> : null) : queue === "todo" ? <>
        <Button look="primary" className={big} disabled={busy || account.done} onClick={() => void finish()}><Check size={16} />Done <Key>D</Key></Button>
        <Button className={big} disabled={busy} onClick={() => void decide("keep")}><KeepDot />Keep instead <Key>K</Key></Button>
      </> : <>
        <Button className={big} disabled={busy} aria-pressed={account.decision === "keep"} onClick={() => void decide("keep")}><KeepDot />Keep <Key>K</Key></Button>
        <Button look="primary" className={big} disabled={busy} aria-pressed={account.decision === "remove" && !account.removeFollower} onClick={() => void decide("remove")}><UnfollowDot />{removeLabel} <Key>R</Key></Button>
        {account.follower ? <Button look="quiet" className={small} disabled={busy} aria-pressed={Boolean(account.removeFollower)} title="Also remove them from your followers" onClick={() => void decide("remove", true)}>{removeLabel} + remove follower <Key>F</Key></Button> : null}
        {account.pending ? null : <Button look="quiet" className={small} disabled={busy} aria-pressed={account.decision === "mute"} onClick={() => void decide("mute")}>Mute <Key>M</Key></Button>}
      </>}
      <Button look="quiet" className={small} disabled={busy} onClick={skip}>Skip <Key>S</Key></Button>
      {queue === "unavailable" ? null : <Button look="quiet" className={small} disabled={busy} title="Instagram says this page isn't available" onClick={() => void setUnavailable(true)}>Not available <Key>X</Key></Button>}
      {browser === "embedded" ? <Button look="quiet" className={small} aria-label="Open in your browser" title="Open in your browser" onClick={() => void openProfile()}><ExternalLink size={16} /></Button> : null}
    </div>
  </div>;
}

/** What you should know or do about this person besides deciding. */
function Notes({ account }: { account: Account }) {
  const { queue, busy, confirming, setDone, acceptSuggestion } = useStore();
  const suggestion = openSuggestions(useStore((s) => s.suggestions), { [account.username]: account }).find((s) => s.username === account.username);
  return <>
    {queue === "todo" ? <Steps account={account} /> : null}
    {suggestion && queue !== "todo" ? <div className="flex flex-wrap items-center gap-3 rounded-3xl bg-fog py-2 pl-5 pr-2 text-sm">
      <p className="min-w-0 flex-1"><b>Claude suggests: {decisionLabel({ ...account, decision: suggestion.decision })}.</b> {suggestion.reason}</p>
      <Button look="primary" disabled={busy} onClick={() => void acceptSuggestion()}><Check size={16} />Approve <Key>A</Key></Button>
    </div> : null}
    {confirming === account.username ? <p role="alert" className="rounded-3xl bg-ink px-5 py-3 text-sm font-medium text-white">
      This is a {account.closeFriend ? "close friend" : "favourite"}. Press the same button again if you are sure.
    </p> : null}
    {queue === "unavailable" ? <p className="text-sm">
      {isDeletedAccount(account.username) ? "Instagram lists this account as deleted." : "Instagram didn't show this profile. It may be deleted, deactivated or suspended, or it blocked you."}
      {" "}There is no page to unfollow from. If it comes back, you can decide on it again.
    </p> : null}
    {account.decision && queue !== "todo" && queue !== "unavailable" ? <label className="flex w-fit items-center gap-2 text-sm">
      <input type="checkbox" className="h-4 w-4 accent-ink" checked={Boolean(account.done)} disabled={busy} onChange={(event) => void setDone(account.username, event.target.checked)} />
      {decisionLabel(account)}: done on Instagram
    </label> : null}
  </>;
}

/** What to do on Instagram for this decision. The app doesn't click anything there. */
function Steps({ account }: { account: Account }) {
  const { busy, showingFollowers, decide, openFollowers, showProfile } = useStore();
  const { following, pending, follower, removeFollower } = account;
  if (account.decision !== "remove" || !follower) {
    return <p className="text-sm">To do on Instagram: <b>{decisionLabel(account)}</b>. The app doesn't click anything there for you.</p>;
  }
  if (!removeFollower) {
    return <div className="flex flex-wrap items-center gap-3 text-sm">
      <p>To do on Instagram: <b>{decisionLabel(account)}</b>. They follow you too.</p>
      <Button disabled={busy} onClick={() => void decide("remove", true)}>Remove as follower too <Key>F</Key></Button>
    </div>;
  }
  return <div className="space-y-2 text-sm">
    <p>To do on Instagram, then press Done:</p>
    <ol className="list-inside list-decimal space-y-1">
      {following || pending ? <li><b>{pending ? "Cancel the request" : "Unfollow"}</b> on their profile.</li> : null}
      <li><b>Remove them as a follower:</b> open your followers, paste the name into the search box and click Remove.</li>
    </ol>
    <div className="flex gap-2">
      <Button disabled={busy} onClick={() => void openFollowers()}>Copy name and open my followers</Button>
      {showingFollowers ? <Button look="quiet" onClick={showProfile}>Back to their profile</Button> : null}
    </div>
  </div>;
}

function Badge({ children }: { children: string }) {
  return <span className="rounded-full border-2 border-ink px-3 py-1 text-sm font-semibold leading-none tracking-normal">{children}</span>;
}

function Finished() {
  const { queue, accounts, openQueue, show } = useStore();
  const todo = accountsToDo(Object.values(accounts)).length;
  return <div className="grid flex-1 place-items-center p-8 text-center">
    <div className="space-y-7">
      <h2 className="mx-auto max-w-2xl text-5xl font-semibold leading-none tracking-tighter">{queue === "todo" ? "Nothing left to do on Instagram" : queue === "unavailable" ? "No unavailable profiles left" : "Everyone in this list is handled"}</h2>
      <div className="flex justify-center gap-2">
        {queue !== "todo" && todo ? <Button look="primary" onClick={() => openQueue("todo")}>Go through the {todo} to do on Instagram</Button> : null}
        <Button onClick={() => show("lists")}>Back to lists</Button>
      </div>
    </div>
  </div>;
}
