import { describe, expect, it } from "vitest";
import { accountsInList, accountsToDo, filterAccounts, nextAccount, sortAccounts } from "./lists";
import type { Account, ImportRecord } from "./types";

const account = (username: string, values: Partial<Account> = {}): Account => ({ username, following: true, follower: false, pending: false, ...values });
const names = (accounts: Account[]) => accounts.map((a) => a.username);

describe("lists", () => {
  const all = [account("a"), account("b", { follower: true }), account("c", { following: false, pending: true }), account("d", { following: false, follower: true }), account("e")];
  it("sorts people into lists", () => {
    const last = { changes: { lostFollowers: ["e", "gone"] } } as unknown as ImportRecord;
    expect(names(accountsInList("notFollowingBack", all))).toEqual(["a", "e"]);
    expect(names(accountsInList("mutual", all))).toEqual(["b"]);
    expect(names(accountsInList("pending", all))).toEqual(["c"]);
    expect(names(accountsInList("following", all))).toEqual(["a", "b", "e"]);
    expect(names(accountsInList("stoppedFollowingYou", all, last))).toEqual(["e"]);
  });
  it("keeps profiles that cannot be opened in their own list", () => {
    const people = [account("a"), account("__deleted__xyz"), account("b", { unavailableSince: "2026-01-01", decision: "remove" }), account("fan", { following: false, follower: true, unavailableSince: "2026-01-01" })];
    expect(names(accountsInList("unavailable", people))).toEqual(["__deleted__xyz", "b"]);
    expect(names(accountsInList("notFollowingBack", people))).toEqual(["a"]);
    expect(accountsToDo(people)).toEqual([]);
  });
  it("lists only unfinished actions as to do", () => {
    expect(names(accountsToDo([account("a", { decision: "remove" }), account("b", { decision: "mute", done: true }), account("c", { decision: "keep" }), account("d", { decision: "remove", following: false })]))).toEqual(["a"]);
  });
  it("filters and sorts, with undated accounts last", () => {
    const dated = [account("x"), account("new", { followedAt: "2025-01-01" }), account("old", { followedAt: "2019-01-01" })];
    expect(names(sortAccounts(dated, "oldest"))).toEqual(["old", "new", "x"]);
    expect(names(sortAccounts(dated, "newest"))).toEqual(["new", "old", "x"]);
    expect(names(filterAccounts(dated, "@NE", "undecided"))).toEqual(["new"]);
  });
});

describe("nextAccount", () => {
  const list = ["a", "b", "c", "d"];
  it("wraps round, so jumping ahead does not leave earlier accounts behind", () => {
    expect(nextAccount(list, "d", (n) => n !== "d", new Set()).username).toBe("a");
  });
  it("brings skipped accounts back once the others are handled", () => {
    const open = new Set(["a", "c"]);
    const first = nextAccount(list, "a", (n) => open.has(n), new Set(["a"]));
    expect(first.username).toBe("c");
    open.delete("c");
    expect(nextAccount(list, "c", (n) => open.has(n), first.skipped)).toEqual({ username: "a", skipped: new Set() });
  });
  it("cycles when everything is skipped and ends only when nothing is open", () => {
    expect(nextAccount(["a", "b"], "b", () => true, new Set(["a", "b"])).username).toBe("a");
    expect(nextAccount(["a"], "a", () => false, new Set()).username).toBeNull();
  });
});
