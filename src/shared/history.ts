import { localDay } from "./lists";
import type { HistoryChanges, HistoryEntry, Library } from "./types";

/**
 * What your lists looked like at each import, oldest first. The library keeps only the current lists and what every
 * import changed, so this goes back from now, one import at a time. Comparing whole lists, instead of showing the saved
 * changes, stays right when an older export was imported later or when exports of another account came in between.
 */
export function importHistory(library: Pick<Library, "accounts" | "imports">): HistoryEntry[] {
  const accounts = Object.values(library.accounts);
  let followers = new Set(accounts.filter((a) => a.follower).map((a) => a.username));
  let following = new Set(accounts.filter((a) => a.following).map((a) => a.username));
  const owner = library.imports[0]?.owner;
  const days = new Map<string, { date: string; followers: Set<string>; following: Set<string> }>();

  for (const { exportedAt, importedAt, owner: exportOwner, changes } of library.imports) {
    const date = exportedAt ?? importedAt;
    const day = localDay(date);
    // The imports are newest first, so the last one of a day wins: it is often a second try after an incomplete export.
    if (!days.has(day) && (!owner || !exportOwner || exportOwner === owner)) days.set(day, { date, followers, following });
    if (!changes) break;
    followers = before(followers, changes.newFollowers, changes.lostFollowers);
    following = before(following, changes.newFollowing, changes.noLongerFollowing);
  }

  const imports = [...days.values()].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  return imports.map((now, i) => {
    const previous = imports[i - 1];
    return {
      date: now.date, followers: now.followers.size, following: now.following.size,
      changes: previous && {
        newFollowers: missingFrom(previous.followers, now.followers), lostFollowers: missingFrom(now.followers, previous.followers),
        newFollowing: missingFrom(previous.following, now.following), noLongerFollowing: missingFrom(now.following, previous.following)
      }
    };
  });
}

const missingFrom = (list: Set<string>, names: Set<string>) => [...names].filter((name) => !list.has(name)).sort();

function before(now: Set<string>, added: string[], removed: string[]): Set<string> {
  const names = new Set([...now, ...removed]);
  for (const name of added) names.delete(name);
  return names;
}

/** The four lists of names in a change, with their titles on screen. */
export const changeGroups = (changes: HistoryChanges) => [
  { title: "New followers", names: changes.newFollowers },
  { title: "No longer follow you", names: changes.lostFollowers },
  { title: "You started following", names: changes.newFollowing },
  { title: "You no longer follow", names: changes.noLongerFollowing }
];
