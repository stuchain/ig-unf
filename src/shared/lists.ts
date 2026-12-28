import { isDeletedAccount } from "./instagram";
import { isConnected } from "./library";
import type { Account, ImportRecord, Suggestion } from "./types";

export type ListId = "notFollowingBack" | "stoppedFollowingYou" | "pending" | "mutual" | "following" | "unavailable";
export type SortOrder = "oldest" | "newest" | "name";
export type DecisionFilter = "all" | "undecided" | "keep" | "remove" | "mute" | "later";

export interface ListInfo {
  id: ListId;
  title: string;
  description: string;
}

export const LISTS: ListInfo[] = [
  { id: "notFollowingBack", title: "Don't follow you back", description: "You follow them, they don't follow you." },
  { id: "stoppedFollowingYou", title: "Stopped following you", description: "Followed you in your previous export, and you still follow them." },
  { id: "pending", title: "Pending requests", description: "You asked to follow them and they haven't accepted." },
  { id: "mutual", title: "Mutual", description: "You follow each other." },
  { id: "following", title: "Everyone you follow", description: "Your following list, except profiles that are not available." },
  { id: "unavailable", title: "Profile not available", description: "Instagram doesn't show these profiles. They may be deleted, deactivated or suspended, or they blocked you." }
];

export function isUnavailable(account: Account): boolean {
  return Boolean(account.unavailableSince) || isDeletedAccount(account.username);
}

/** You marked the unfollow as done. The last export may still list them, because it is from before that. */
export function isUnfollowed(account: Account): boolean {
  return account.decision === "remove" && Boolean(account.done);
}

export const followingNow = (account: Account): boolean => account.following && !isUnfollowed(account);
export const followerNow = (account: Account): boolean => account.follower && !(isUnfollowed(account) && account.removeFollower);

/** Accounts whose profile cannot be opened are only in their own list, so they don't get in the way of the others. People you have unfollowed are in none. */
export function accountsInList(id: ListId, everyone: Account[], lastImport?: ImportRecord): Account[] {
  const connected = everyone.filter((a) => !isUnfollowed(a));
  if (id === "unavailable") return connected.filter((a) => (a.following || a.pending) && isUnavailable(a));
  const accounts = connected.filter((a) => !isUnavailable(a));
  switch (id) {
    case "notFollowingBack": return accounts.filter((a) => a.following && !a.follower);
    case "stoppedFollowingYou": {
      const lost = new Set(lastImport?.changes?.lostFollowers);
      return accounts.filter((a) => a.following && !a.follower && lost.has(a.username));
    }
    case "pending": return accounts.filter((a) => a.pending);
    case "mutual": return accounts.filter((a) => a.following && a.follower);
    case "following": return accounts.filter((a) => a.following);
  }
}

/** You put this one off, and the day to decide has not come yet. */
export function isWaiting(account: Account, now = new Date()): boolean {
  return !account.decision && account.askAgainAt !== undefined && Date.parse(account.askAgainAt) > now.getTime();
}

/** The day on this computer's calendar, as 2027-01-31. */
export function localDay(iso: string): string {
  const date = new Date(iso);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
}

/** Still to be decided on, now. */
export function isUndecided(account: Account, now = new Date()): boolean {
  return !account.decision && !isWaiting(account, now);
}

/** People you put off whose day has come, and who don't follow you according to your last import. */
export function accountsToAskAgain(accounts: Account[], now = new Date()): Account[] {
  return accounts.filter((a) => a.askAgainAt && isUndecided(a, now) && (a.following || a.pending) && !a.follower && !isUnavailable(a));
}

/** Decisions that still need you to do something on Instagram. */
export function accountsToDo(accounts: Account[]): Account[] {
  return accounts.filter((a) => (a.decision === "remove" || a.decision === "mute") && !a.done && isConnected(a) && !isUnavailable(a));
}

/** The people in a list you can choose from once more: kept or muted. Whoever is still to do or put off stays as it is. */
export function accountsToPickAgain(id: ListId, everyone: Account[], lastImport?: ImportRecord): Account[] {
  if (id === "unavailable") return [];
  return accountsInList(id, everyone, lastImport).filter((a) => a.decision === "keep" || (a.decision === "mute" && a.done));
}

/** Suggestions still worth showing: for accounts in your lists that you have not decided on yourself. */
export function openSuggestions(suggestions: Suggestion[], accounts: Record<string, Account>, now = new Date()): Suggestion[] {
  return suggestions.filter(({ username, decision }) => {
    const account = Object.hasOwn(accounts, username) ? accounts[username] : undefined;
    return account && (account.following || account.pending) && isUndecided(account, now) && !isUnavailable(account)
      && !(account.pending && decision === "mute");
  });
}

export function sortAccounts(accounts: Account[], order: SortOrder): Account[] {
  const byName = (a: Account, b: Account) => a.username.localeCompare(b.username);
  if (order === "name") return [...accounts].sort(byName);
  const time = (a: Account) => a.followedAt ?? a.requestedAt;
  return [...accounts].sort((a, b) => {
    const [x, y] = [time(a), time(b)];
    // Accounts without a date go last in either order.
    if (!x || !y) return x ? -1 : y ? 1 : byName(a, b);
    return (order === "oldest" ? x.localeCompare(y) : y.localeCompare(x)) || byName(a, b);
  });
}

export function filterAccounts(accounts: Account[], query: string, filter: DecisionFilter, now = new Date()): Account[] {
  const needle = query.trim().replace(/^@/, "").toLowerCase();
  const fits = (a: Account) => (filter === "all" || (filter === "undecided" ? isUndecided(a, now) : filter === "later" ? isWaiting(a, now) : a.decision === filter));
  return accounts.filter((a) => a.username.includes(needle) && fits(a));
}

/**
 * Chooses the next account: the first open one after `current`, wrapping round to the start.
 * Skipped accounts come back once nothing else is open, so a list only ends when all are handled.
 */
export function nextAccount(
  usernames: string[], current: string | null, isOpen: (username: string) => boolean, skipped: ReadonlySet<string>
): { username: string | null; skipped: ReadonlySet<string> } {
  const start = current ? usernames.indexOf(current) + 1 : 0;
  const ordered = [...usernames.slice(start), ...usernames.slice(0, start)].filter(isOpen);
  const fresh = ordered.find((username) => !skipped.has(username));
  if (fresh) return { username: fresh, skipped };
  return { username: ordered[0] ?? null, skipped: new Set() };
}
