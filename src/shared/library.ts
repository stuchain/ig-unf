import type { Account, Decision, ExportData, ExportEntry, ImportChanges, ImportRecord, LaterDays, Library } from "./types";

const DAY = 24 * 60 * 60 * 1000;
const KEPT_IMPORTS = 20;

export function emptyLibrary(): Library {
  return { version: 1, accounts: {}, imports: [], settings: { browser: "embedded" }, dismissedDownloads: [] };
}

/** Safe for usernames such as "constructor" that every object also has as a property. */
export function findAccount(library: Pick<Library, "accounts">, username: string): Account | undefined {
  return Object.hasOwn(library.accounts, username) ? library.accounts[username] : undefined;
}

/** True while there is still something on Instagram for the decision "remove" to undo. */
export function isConnected(account: Account): boolean {
  return account.following || account.pending || Boolean(account.removeFollower && account.follower);
}

const byUsername = (entries: ExportEntry[] = []) => new Map(entries.map((entry) => [entry.username, entry]));

/** Replaces the follow lists with the ones in an export and keeps every decision. Does not change its input. */
export function applyExport(library: Library, data: ExportData, now = new Date()): Library {
  const following = byUsername(data.following);
  const followers = byUsername(data.followers);
  const pending = byUsername(data.pending);
  const closeFriends = data.closeFriends && byUsername(data.closeFriends);
  const favorites = data.favorites && byUsername(data.favorites);
  const isFirst = library.imports.length === 0;
  const changes: ImportChanges = { newFollowers: [], lostFollowers: [], newFollowing: [], noLongerFollowing: [], completed: [] };
  const accounts: Record<string, Account> = {};

  for (const username of new Set([...Object.keys(library.accounts), ...following.keys(), ...followers.keys(), ...pending.keys()])) {
    const before = findAccount(library, username);
    const account: Account = {
      ...before,
      username,
      following: following.has(username),
      follower: followers.has(username),
      pending: pending.has(username) && !following.has(username),
      followedAt: following.get(username)?.date ?? before?.followedAt,
      followerSince: followers.get(username)?.date ?? before?.followerSince,
      requestedAt: pending.get(username)?.date ?? before?.requestedAt,
      closeFriend: closeFriends ? closeFriends.has(username) : before?.closeFriend,
      favorite: favorites ? favorites.has(username) : before?.favorite
    };
    const wasOpen = Boolean(before && isConnected(before));
    const isOpen = isConnected(account);

    // The question was if they would follow you back. It is answered, or no longer there.
    if (account.follower || !(account.following || account.pending)) delete account.askAgainAt;

    if (account.decision === "remove") {
      if (!isOpen && wasOpen && !account.done) {
        account.done = true;
        account.doneAt = now.toISOString();
        changes.completed.push(username);
      } else if (isOpen && account.done) {
        if (!isFirst && !wasOpen) {
          // One of you followed the other again after the removal, so the old decision no longer applies.
          delete account.decision;
          delete account.decidedAt;
          delete account.removeFollower;
          delete account.done;
          delete account.doneAt;
        } else if (!isOlderThanAction(data.exportedAt, account.doneAt)) {
          // Marked done, but a later export still lists it.
          account.done = false;
          delete account.doneAt;
        }
      }
    }

    if (!before?.follower && account.follower) changes.newFollowers.push(username);
    if (before?.follower && !account.follower) changes.lostFollowers.push(username);
    if (!before?.following && account.following) changes.newFollowing.push(username);
    if (before?.following && !account.following) changes.noLongerFollowing.push(username);

    if (isOpen || account.follower || account.decision || account.note) accounts[username] = account;
  }

  const record: ImportRecord = {
    fileName: data.fileName,
    owner: data.owner,
    importedAt: now.toISOString(),
    exportedAt: data.exportedAt,
    counts: { following: following.size, followers: followers.size, pending: pending.size },
    changes: isFirst ? undefined : changes
  };
  return { ...library, accounts, imports: [record, ...library.imports].slice(0, KEPT_IMPORTS) };
}

/** Export times are only accurate to about a day, so an action in the last day may be missing from the export. */
function isOlderThanAction(exportedAt?: string, doneAt?: string): boolean {
  if (!exportedAt || !doneAt) return false;
  return Date.parse(exportedAt) < Date.parse(doneAt) + DAY;
}

/** Reasons to look twice before importing. An incomplete export would make people look like they left. */
export function exportWarnings(library: Library, data: ExportData): string[] {
  const warnings: string[] = [];
  const last = library.imports[0];
  if (last?.owner && data.owner && last.owner !== data.owner) {
    warnings.push(`This export is for @${data.owner}, but your lists are for @${last.owner}. Importing it will replace those lists.`);
  }
  if (last?.exportedAt && data.exportedAt && Date.parse(data.exportedAt) < Date.parse(last.exportedAt) - DAY) {
    warnings.push("This export is older than the one you imported last.");
  }
  const dropped = (now: number, before?: number) => before !== undefined && before >= 20 && now < before * 0.7;
  if (dropped(data.following.length, last?.counts.following) || dropped(data.followers.length, last?.counts.followers)) {
    warnings.push("This export has far fewer accounts than your last one. Check that you chose “All time” as the date range on Instagram.");
  } else if (!last) {
    const dates = [...data.following, ...data.followers].flatMap((entry) => (entry.date ? [Date.parse(entry.date)] : []));
    const end = data.exportedAt ? Date.parse(data.exportedAt) : Date.now();
    const oldest = dates.reduce((a, b) => Math.min(a, b), Infinity);
    if (dates.length && end - oldest < 370 * DAY) {
      warnings.push("Everyone in this export was added in the last year. If your account is older, export again with “All time” as the date range.");
    }
  }
  if (data.followers.length === 0) warnings.push("The followers list is empty, so everyone will look like they don't follow you back.");
  if (!data.pending) warnings.push("This export has no list of pending requests, so none will be shown.");
  return warnings;
}

export function decide(account: Account, decision: Decision, removeFollower = false, now = new Date()): Account {
  // Repeating a decision keeps its completion; a different one has to be carried out again.
  if (account.decision === decision && Boolean(account.removeFollower) === removeFollower) return account;
  const { done: _done, doneAt: _doneAt, removeFollower: _removeFollower, askAgainAt: _askAgainAt, ...rest } = account;
  return { ...rest, decision, decidedAt: now.toISOString(), ...(removeFollower ? { removeFollower } : {}) };
}

/** Leaves someone undecided until the start of a later day. */
export function askLater(account: Account, days: LaterDays, now = new Date()): Account {
  const { decision: _decision, decidedAt: _decidedAt, done: _done, doneAt: _doneAt, removeFollower: _removeFollower, ...rest } = account;
  return { ...rest, askAgainAt: new Date(now.getFullYear(), now.getMonth(), now.getDate() + days).toISOString() };
}

export function markDone(account: Account, done: boolean, now = new Date()): Account {
  if (done && !account.decision) throw new Error("Choose a decision before marking it done.");
  return { ...account, done, doneAt: done ? now.toISOString() : undefined };
}
