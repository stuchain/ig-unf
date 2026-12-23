import { isDeletedAccount } from "./instagram";
import { isConnected } from "./library";
import type { Account, ImportRecord, Suggestion } from "./types";

export type ListId = "notFollowingBack" | "stoppedFollowingYou" | "pending" | "mutual" | "following" | "unavailable";
export type SortOrder = "oldest" | "newest" | "name";
export type DecisionFilter = "all" | "undecided" | "keep" | "remove" | "mute";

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

/** Accounts whose profile cannot be opened are only in their own list, so they don't get in the way of the others. */
export function accountsInList(id: ListId, everyone: Account[], lastImport?: ImportRecord): Account[] {
  if (id === "unavailable") return everyone.filter((a) => (a.following || a.pending) && isUnavailable(a));
  const accounts = everyone.filter((a) => !isUnavailable(a));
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

/** Decisions that still need you to do something on Instagram. */
export function accountsToDo(accounts: Account[]): Account[] {
  return accounts.filter((a) => (a.decision === "remove" || a.decision === "mute") && !a.done && isConnected(a) && !isUnavailable(a));
}

/** Suggestions still worth showing: for accounts in your lists that you have not decided on yourself. */
export function openSuggestions(suggestions: Suggestion[], accounts: Record<string, Account>): Suggestion[] {
  return suggestions.filter(({ username, decision }) => {
    const account = Object.hasOwn(accounts, username) ? accounts[username] : undefined;
    return account && (account.following || account.pending) && !account.decision && !isUnavailable(account)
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

export function filterAccounts(accounts: Account[], query: string, filter: DecisionFilter): Account[] {
  const needle = query.trim().replace(/^@/, "").toLowerCase();
  return accounts.filter((a) =>
    a.username.includes(needle) && (filter === "all" || (filter === "undecided" ? !a.decision : a.decision === filter)));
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
