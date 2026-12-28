import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Check, ExternalLink } from "lucide-react";
import { accountsToDo, filterAccounts, isUndecided, isUnavailable, isWaiting, openSuggestions, type DecisionFilter, type SortOrder } from "../../shared/lists";
import { followersUrl, isDeletedAccount, profileUrl } from "../../shared/instagram";
import type { Account } from "../../shared/types";
import { stopGenie } from "../genie";
import { animate, inTurn, motionLevel, useLeaving } from "../motion";
import { listTitle, useStore } from "../state/useStore";
import { ActionIcon } from "./ActionIcon";
import { DecisionDot, Dot } from "./Dots";
import { InstagramPane } from "./InstagramPane";
import { Messages } from "./Messages";
import { Name, Rolling } from "./Name";
import { NextRoundButton, useNextRound } from "./NextRound";
import { Button, formatDate, inputClass, selectClass } from "./ui";

export const decisionLabel = (account: Account) =>
  !account.decision ? (isWaiting(account) ? "Later" : "") : account.decision === "keep" ? "Keep" : account.decision === "mute" ? "Mute" : `${account.pending ? "Cancel request" : "Unfollow"}${account.removeFollower ? " + remove" : ""}`;

const LIST_OPEN_KEY = "listOpen";

export function ReviewView() {
  const { queue, current, accounts, browser, lastImport, showingFollowers, openProfile } = useStore();
  const [listOpen, setListOpen] = useState(() => localStorage.getItem(LIST_OPEN_KEY) === "yes");
  const list = useLeaving(listOpen || null);
  const account = current ? accounts[current] : undefined;
  useEffect(() => stopGenie, []);
  const toggleList = () => { localStorage.setItem(LIST_OPEN_KEY, listOpen ? "no" : "yes"); setListOpen(!listOpen); };
  return <div className="flex min-h-0 flex-1 flex-col">
    <div className="space-y-3 px-6 pb-3 pt-2">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        {account ? <Person account={account} /> : <div />}
        <Progress listOpen={listOpen} toggleList={toggleList} />
      </div>
      {account ? <><PeopleStrip /><Notes account={account} /></> : null}
    </div>
    <div className="relative flex min-h-0 flex-1 border-t border-line">
      {list.shown ? <QueueList key={queue} leaving={list.leaving} /> : null}
      <div className="flex min-w-0 flex-1 flex-col">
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
  const open = useMemo(() => new Set(queue === "todo" ? accountsToDo(members) : members.filter((a) => isUndecided(a) && !isUnavailable(a))), [queue, members]);
  const handled = members.length - open.size;
  const unavailable = members.filter(isUnavailable).length;
  const count = (queue === "unavailable" ? unavailable : handled).toLocaleString();
  const progress = queue === "unavailable" ? "accounts" : `of ${members.length.toLocaleString()} ${queue === "todo" ? "finished" : "handled"}`;
  return { queue, members, open, count, progress };
}

function Person({ account }: { account: Account }) {
  const { queue, busy, setDone } = useStore();
  const canBeDone = account.decision && account.decision !== "keep" && queue !== "todo" && queue !== "unavailable";
  const facts = [
    account.following ? (account.followedAt ? `You followed them on ${formatDate(account.followedAt)}.` : "You follow them.") : "",
    account.pending ? (account.requestedAt ? `You asked to follow them on ${formatDate(account.requestedAt)}.` : "Your request is waiting.") : "",
    account.follower ? "They follow you." : "They don't follow you.",
    isWaiting(account) ? `You'll be asked again on ${formatDate(account.askAgainAt)}.`
      : account.askAgainAt && !account.decision ? `You put this off until ${formatDate(account.askAgainAt)}.` : "",
    account.note ? `Note: ${account.note}` : ""
  ].filter(Boolean);
  // Keyed by name, so each next person comes in instead of the letters changing in place.
  return <div className="min-w-0 flex-1">
    <h1 className="flex flex-wrap items-center gap-x-3 break-all text-[clamp(28px,3.4vw,48px)] font-semibold leading-[1.1] tracking-tighter"><Name username={account.username} />
      {account.closeFriend ? <Badge>Close friend</Badge> : null}{account.favorite ? <Badge>Favourite</Badge> : null}
    </h1>
    <div key={account.username} className="rise mt-1 flex flex-wrap items-center gap-x-5 text-soft" style={inTurn(2)}>
      <p>{facts.join(" ")}</p>
      {canBeDone ? <label className="flex items-center gap-2 text-sm font-medium text-ink">
        <input type="checkbox" className="h-4 w-4 accent-ink" checked={Boolean(account.done)} disabled={busy} onChange={(event) => void setDone(account.username, event.target.checked)} />
        {decisionLabel(account)}: done on Instagram
      </label> : null}
    </div>
  </div>;
}

function Progress({ listOpen, toggleList }: { listOpen: boolean; toggleList: () => void }) {
  const { queue, count, progress } = useQueue();
  return <div className="flex items-center gap-4 text-right text-sm">
    <div><p className="font-semibold">{listTitle(queue)}</p><p className="tabular-nums text-soft"><Rolling value={count} /> {progress}</p></div>
    <Button aria-expanded={listOpen} onClick={toggleList}>{listOpen ? "Hide list" : "Show list"}</Button>
  </div>;
}

/** Ticks to show at once. A longer queue shows the part around the current person. */
const STRIP_SIZE = 41;

/** One tick for each person: dark when handled, tall for the one on screen. The list offers the same by keyboard. */
function PeopleStrip() {
  const { current, queueNames, select } = useStore();
  const { members, open } = useQueue();
  const position = Math.max(0, members.findIndex((a) => a.username === current));
  const start = Math.max(0, Math.min(position - Math.floor(STRIP_SIZE / 2), members.length - STRIP_SIZE));
  const shown = members.slice(start, start + STRIP_SIZE);
  const strip = useRef<HTMLDivElement>(null);
  const before = useRef({ start, queueNames });
  useLayoutEffect(() => {
    // In a long queue the current tick stays in the middle and the others glide past it.
    const moved = start - before.current.start;
    if (moved && Math.abs(moved) <= 5 && before.current.queueNames === queueNames) {
      animate(strip.current, [{ transform: `translateX(calc((100% + 4px) * ${moved / shown.length}))` }, { transform: "none" }]);
    }
    before.current = { start, queueNames };
  }, [start, queueNames, shown.length]);
  useLayoutEffect(() => {
    // The next tick lands like a drop, and the ones around it feel it.
    if (motionLevel() !== "lots") return;
    [...strip.current?.children ?? []].forEach((tick, i) => {
      const away = Math.abs(i - (position - start));
      if (away && away < 9) animate(tick, [{ transform: "none", easing: "ease-out" }, { transform: `translateY(${-9 / away - 1}px)`, offset: 0.12 }, { transform: "none" }], away * 30);
    });
  }, [position, start]);
  return <div aria-hidden className="overflow-x-clip"><div ref={strip} className="flex gap-1">
    {shown.map((a) => <button key={a.username} type="button" tabIndex={-1} title={a.username} onClick={() => select(a.username)} className="group flex h-6 min-w-0 max-w-24 flex-1 items-center">
      <span className={`block w-full rounded-full tick ${a.username === current ? "h-4 bg-ink" : `h-1.5 group-hover:h-3 ${open.has(a) ? "bg-line" : "bg-ink"}`}`} />
    </button>)}
  </div></div>;
}

function QueueList({ leaving }: { leaving: boolean }) {
  const { queue, current, sort, setSort, select } = useStore();
  const { members } = useQueue();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<DecisionFilter>("all");
  const currentItem = useRef<HTMLButtonElement>(null);
  const visible = useMemo(() => filterAccounts(members, query, filter), [members, query, filter]);
  const marker = useRef<HTMLSpanElement>(null);
  const markerWas = useRef(0);
  useLayoutEffect(() => {
    const item = currentItem.current?.parentElement;
    if (!item) return;
    item.scrollIntoView({ block: "nearest" });
    // The mark slides over from the person before, unless that is far away.
    const moved = markerWas.current - item.offsetTop;
    if (markerWas.current && moved && Math.abs(moved) < 400) animate(marker.current, [{ transform: `translateY(${moved}px)` }, { transform: "none" }]);
    markerWas.current = item.offsetTop;
  }, [current]);

  return <aside aria-label="People in this list" inert={leaving} className={`flex w-72 shrink-0 flex-col border-r border-line bg-paper ${leaving ? "slide-out absolute inset-y-0 left-0 z-10" : "slide-in"}`}>
    <div className="space-y-2 px-4 py-3">
      <input aria-label="Search accounts" placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} className={`${inputClass} w-full`} />
      <div className="flex gap-2">
        <select aria-label="Show" value={filter} onChange={(event) => setFilter(event.target.value as DecisionFilter)} className={`${selectClass} min-w-0 flex-1`}>
          <option value="all">All</option>{queue === "todo" ? null : <option value="undecided">Undecided</option>}
          <option value="keep">Keep</option><option value="remove">Unfollow</option><option value="mute">Mute</option>{queue === "todo" ? null : <option value="later">Later</option>}
        </select>
        <select aria-label="Order" value={sort} onChange={(event) => setSort(event.target.value as SortOrder)} className={`${selectClass} min-w-0 flex-1`}>
          <option value="oldest">Oldest first</option><option value="newest">Newest first</option><option value="name">A to Z</option>
        </select>
      </div>
    </div>
    <ul className="relative min-h-0 flex-1 overflow-auto px-3 pb-3">
      {visible.map((a, i) => <li key={a.username} className={i < 24 ? "rise relative" : "relative"} style={{ ...inTurn(i), ...(a.username === current ? {} : { contentVisibility: "auto", containIntrinsicSize: "auto 36px" }) }}>
        {a.username === current ? <span ref={marker} aria-hidden className="absolute inset-0 rounded-full bg-ink" /> : null}
        <button type="button" ref={a.username === current ? currentItem : undefined} aria-current={a.username === current || undefined} onClick={() => select(a.username)}
          className={`relative flex w-full items-center gap-2.5 rounded-full px-3 py-2 !outline-offset-[-4px] !outline-current text-left text-sm transition-colors ${a.username === current ? "font-semibold text-paper" : "hover:bg-fog"}`}>
          <span className="flex w-3 shrink-0 justify-center"><DecisionDot account={a} /></span>
          <span title={a.username} className="min-w-0 flex-1 truncate">{a.username}</span>
          <span className="shrink-0 text-xs opacity-70">{queue !== "unavailable" && isUnavailable(a) ? "Not available" : `${decisionLabel(a)}${a.done ? " ✓" : ""}`}</span>
        </button>
      </li>)}
      {visible.length ? null : <li className="p-3 text-sm text-soft">No accounts match.</li>}
    </ul>
  </aside>;
}

/** Below the profile rather than over it, so it never covers Instagram's own buttons. */
function DecisionBar({ account }: { account: Account }) {
  const { members } = useQueue();
  // Shown for everyone when anyone here follows you, so the buttons stay in place from one person to the next.
  const canRemoveFollowers = members.some((a) => a.follower);
  // The other way round for asking later: that is only for people who don't follow you.
  const canAskLater = members.some((a) => !a.follower);
  const { queue, busy, browser, choosingDays, decide, chooseDays, finish, skip, setUnavailable, openProfile } = useStore();
  const removeLabel = account.pending ? "Cancel request" : "Unfollow";
  const big = "px-6 py-3 text-base aria-pressed:outline aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-ink";
  const small = "px-3.5 py-3 aria-pressed:bg-fog aria-pressed:underline";
  return <div className="relative flex justify-center bg-fog px-4 py-3">
    <Messages className="bottom-full pb-3" />
    <div role="group" aria-label="Decide" className="relative flex flex-wrap items-center justify-center gap-1.5 rounded-[32px] bg-paper p-2 shadow-lg shadow-black/10">
      {choosingDays ? <DayChoice className={big} /> : null}
      <div className={choosingDays ? "invisible contents" : "contents"}>
      {queue === "unavailable" ? (account.unavailableSince ? <Button look="primary" className={big} disabled={busy} onClick={() => void setUnavailable(false)}><Check size={16} />It opens again</Button> : null) : queue === "todo" ? <>
        <Button shortcut="D" look="primary" className={big} disabled={busy || account.done} onClick={() => void finish()}><Check size={16} />Done</Button>
        <Button shortcut="K" className={big} disabled={busy} onClick={() => void decide("keep")}><ActionIcon icon="keep" />Keep instead</Button>
      </> : <>
        <Button shortcut="K" className={big} disabled={busy} aria-pressed={account.decision === "keep"} onClick={() => void decide("keep")}><ActionIcon icon="keep" />Keep</Button>
        <Button shortcut="R" look="primary" className={big} disabled={busy} aria-pressed={account.decision === "remove" && !account.removeFollower} onClick={() => void decide("remove")}><ActionIcon icon="unfollow" />{removeLabel}</Button>
        {canRemoveFollowers ? <Button shortcut="F" look="quiet" className={small} disabled={busy || !account.follower} aria-pressed={Boolean(account.removeFollower)} title={account.follower ? "Also remove them from your followers" : "They don't follow you"} onClick={() => void decide("remove", true)}>{removeLabel} + remove follower</Button> : null}
        {account.pending ? null : <Button shortcut="M" look="quiet" className={small} disabled={busy} aria-pressed={account.decision === "mute"} onClick={() => void decide("mute")}><ActionIcon icon="mute" />Mute</Button>}
        {canAskLater ? <Button shortcut="L" look="quiet" className={small} disabled={busy || account.follower} aria-pressed={isWaiting(account)} title={account.follower ? "They already follow you" : "Decide in 30 or 90 days, if they still don't follow you"} onClick={() => chooseDays(true)}><ActionIcon icon="later" />Ask later</Button> : null}
      </>}
      <Button shortcut="S" look="quiet" className={small} disabled={busy} onClick={skip}>Skip</Button>
      {queue === "unavailable" ? null : <Button shortcut="X" look="quiet" className={small} disabled={busy} title="Instagram says this page isn't available" onClick={() => void setUnavailable(true)}>Not available</Button>}
      {browser === "embedded" ? <Button look="quiet" className={small} aria-label="Open in your browser" title="Open in your browser" onClick={() => void openProfile()}><ExternalLink size={16} /></Button> : null}
      </div>
    </div>
  </div>;
}

/** Lies where the other buttons are. They keep their room, so Instagram stays put. */
function DayChoice({ className }: { className: string }) {
  const { busy, askLater, chooseDays } = useStore();
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus();
    // Closing takes the focused button away, so the one that opened this gets the focus back.
    return () => { requestAnimationFrame(() => { if (document.activeElement === document.body) document.querySelector<HTMLElement>('[data-shortcut="L"]')?.focus(); }); };
  }, []);
  return <div className="appear absolute inset-0 flex items-center justify-center gap-1.5">
    <p className="px-4 text-sm font-medium">If they still don't follow you, ask again in</p>
    <Button ref={first} shortcut="3" className={className} disabled={busy} onClick={() => void askLater(30)}>30 days</Button>
    <Button shortcut="9" className={className} disabled={busy} onClick={() => void askLater(90)}>90 days</Button>
    <Button shortcut="Esc" look="quiet" className="px-3.5 py-3" disabled={busy} onClick={() => chooseDays(false)}>Cancel</Button>
  </div>;
}

/** What you should know or do about this person besides deciding. */
function Notes({ account }: { account: Account }) {
  const { queue, busy, acceptSuggestion } = useStore();
  const suggestion = openSuggestions(useStore((s) => s.suggestions), { [account.username]: account }).find((s) => s.username === account.username);
  return <>
    {queue === "todo" ? <Steps account={account} /> : null}
    {suggestion && queue !== "todo" ? <div className="rise flex flex-wrap items-center gap-3 rounded-3xl bg-fog py-2 pl-5 pr-2 text-sm">
      <p className="min-w-0 flex-1"><b>Claude suggests: {decisionLabel({ ...account, decision: suggestion.decision })}.</b> {suggestion.reason}</p>
      <Button shortcut="A" look="primary" disabled={busy} onClick={() => void acceptSuggestion()}><Check size={16} />Approve</Button>
    </div> : null}
    {queue === "unavailable" ? <p className="text-sm">
      {isDeletedAccount(account.username) ? "Instagram lists this account as deleted." : "Instagram didn't show this profile. It may be deleted, deactivated or suspended, or it blocked you."}
      {" "}There is no page to unfollow from. If it comes back, you can decide on it again.
    </p> : null}
  </>;
}

/** What to do on Instagram for this decision. The app doesn't click anything there. One height for all, so the profile stays put. */
function Steps({ account }: { account: Account }) {
  const { busy, showingFollowers, decide, openFollowers, showProfile } = useStore();
  const { following, pending, follower, removeFollower } = account;
  const label = <b>{decisionLabel(account)}</b>;
  const [text, action] = account.decision !== "remove" || !follower
    ? [<p>To do on Instagram: {label}. The app doesn't click anything there for you.</p>, null]
    : !removeFollower
    ? [<p>To do on Instagram: {label}. They follow you too.</p>, <Button shortcut="F" disabled={busy} onClick={() => void decide("remove", true)}>Remove as follower too</Button>]
    : [<ol className="list-inside list-decimal">
        {following || pending ? <li><b>{pending ? "Cancel the request" : "Unfollow"}</b> on their profile.</li> : null}
        <li><b>Remove them as a follower:</b> open your followers, paste the name into the search box and click Remove.</li>
      </ol>, <>
        {showingFollowers ? <Button look="quiet" onClick={showProfile}>Back to their profile</Button> : null}
        <Button disabled={busy} onClick={() => void openFollowers()}>Copy name and open my followers</Button>
      </>];
  return <div className="flex min-h-10 items-center justify-between gap-6 text-sm">{text}{action ? <div className="flex shrink-0 gap-2">{action}</div> : null}</div>;
}

function Badge({ children }: { children: string }) {
  return <span className="rounded-full border-2 border-ink px-3 py-1 text-sm font-semibold leading-none tracking-normal">{children}</span>;
}

/** Where each little dot of the celebration flies to. */
const BURST = Array.from({ length: 16 }, (_, i) => {
  const angle = (i / 16) * Math.PI * 2 + 0.2;
  const far = 90 + ((i * 53) % 70);
  return { "--x": `${Math.round(Math.cos(angle) * far * 1.7)}px`, "--y": `${Math.round(Math.sin(angle) * far)}px`, ...inTurn(i % 4) } as CSSProperties;
});

/** The two dots jump for joy. With a lot of animation they throw smaller ones around. */
function Celebration() {
  return <div aria-hidden className="relative mx-auto h-12 w-24">
    {BURST.map((style, i) => <span key={i} style={style} className={`burst absolute left-1/2 top-1/2 -ml-1.5 -mt-1.5 h-3 w-3 rounded-full ${i % 2 ? "border-2 border-ink" : "bg-ink"}`} />)}
    <svg viewBox="0 0 41 20" fill="none" className="h-12 overflow-visible"><g className="jump"><Dot x={10} kind="full" /></g><g className="jump" style={inTurn(4)}><Dot x={31} kind="ring" /></g></svg>
  </div>;
}

function Finished() {
  const { queue, accounts, openQueue, show } = useStore();
  const todo = accountsToDo(Object.values(accounts)).length;
  const isList = queue !== "todo" && queue !== "suggested" && queue !== "askAgain" && queue !== "unavailable";
  const round = useNextRound(isList ? queue : undefined);
  const offerRound = (isList || queue === "todo") && round.left + round.again > 0;
  return <div className="relative grid flex-1 place-items-center p-8 text-center">
    <Messages className="bottom-6" />
    <div className="space-y-7">
      <Celebration />
      <h2 style={inTurn(2)} className="rise mx-auto max-w-2xl text-5xl font-semibold leading-none tracking-tighter">{queue === "todo" ? "Nothing left to do on Instagram" : queue === "unavailable" ? "No unavailable profiles left" : "Everyone in this list is handled"}</h2>
      {offerRound && !round.left ? <p style={inTurn(3)} className="rise mx-auto max-w-xl text-balance text-soft">
        Changed your mind about someone? Pick again{isList ? "" : ` from “${round.title}”`} to go through the {round.again === 1 ? "one person" : `${round.again.toLocaleString()} people`} you kept or muted. The people you unfollowed stay out.
      </p> : null}
      <div style={inTurn(4)} className="rise flex flex-wrap justify-center gap-2">
        {queue !== "todo" && todo ? <Button look="primary" onClick={() => openQueue("todo")}>Go through the {todo} to do on Instagram</Button> : null}
        {offerRound ? <NextRoundButton round={round} short look={todo ? "secondary" : "primary"} /> : null}
        <Button onClick={() => show("lists")}>Back to lists</Button>
      </div>
    </div>
  </div>;
}
