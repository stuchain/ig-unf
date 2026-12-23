import { describe, expect, it } from "vitest";
import { applyExport, decide, emptyLibrary, exportWarnings, markDone } from "./library";
import { accountsToDo } from "./lists";
import type { ExportData, Library } from "./types";

const people = (names: string[], date = "2019-01-01T00:00:00.000Z") => names.map((username) => ({ username, date }));
const data = (following: string[], followers: string[], extra: Partial<ExportData> = {}): ExportData =>
  ({ fileName: "e.zip", exportedAt: "2026-12-20T00:00:00.000Z", following: people(following), followers: people(followers), pending: [], ...extra });
const change = (library: Library, name: string, work: (a: Library["accounts"][string]) => Library["accounts"][string]): Library =>
  ({ ...library, accounts: { ...library.accounts, [name]: work(library.accounts[name]) } });

describe("applyExport", () => {
  it("keeps decisions and reports what changed", () => {
    let library = applyExport(emptyLibrary(), data(["a", "b"], ["b", "c"]));
    expect(library.imports[0].changes).toBeUndefined();
    library = change(library, "a", (a) => decide(a, "keep"));
    library = applyExport(library, data(["a", "b", "n"], ["a"]));
    expect(library.accounts.a.decision).toBe("keep");
    expect(library.imports[0].changes).toEqual({ newFollowers: ["a"], lostFollowers: ["b", "c"], newFollowing: ["n"], noLongerFollowing: [], completed: [] });
    expect(library.accounts.c).toBeUndefined();
  });
  it("ticks off finished unfollows and cancelled requests", () => {
    let library = applyExport(emptyLibrary(), data(["a", "b"], [], { pending: people(["p"]) }));
    for (const name of ["a", "p"]) library = change(library, name, (a) => decide(a, "remove"));
    library = applyExport(library, data(["b"], []));
    expect(library.imports[0].changes?.completed).toEqual(["a", "p"]);
    expect(library.accounts.a.done).toBe(true);
  });
  it("reopens an unfollow a later export disproves, but not one done after the export was made", () => {
    let library = applyExport(emptyLibrary(), data(["a"], []));
    library = change(library, "a", (a) => markDone(decide(a, "remove"), true, new Date("2026-12-21T00:00:00Z")));
    expect(applyExport(library, data(["a"], [])).accounts.a.done).toBe(true);
    expect(applyExport(library, data(["a"], [], { exportedAt: "2026-12-30T00:00:00.000Z" })).accounts.a.done).toBe(false);
  });
  it("drops an old unfollow when you follow the account again", () => {
    let library = applyExport(emptyLibrary(), data(["a", "b"], []));
    library = change(library, "a", (a) => markDone(decide(a, "remove"), true));
    library = applyExport(library, data(["b"], []));
    library = applyExport(library, data(["a", "b"], []));
    expect(library.accounts.a.decision).toBeUndefined();
  });
  it("handles usernames that are also names of object properties", () => {
    const library = applyExport(emptyLibrary(), data(["constructor", "tostring"], []));
    expect(library.accounts.constructor).toMatchObject({ username: "constructor", following: true });
  });
});

describe("exportWarnings", () => {
  const many = Array.from({ length: 100 }, (_, i) => `u${i}`);
  it("accepts a normal export", () => expect(exportWarnings(emptyLibrary(), data(many, many))).toEqual([]));
  it("warns about another account, an older export and a missing part", () => {
    const library = applyExport(emptyLibrary(), data(many, many, { owner: "me" }));
    const warnings = exportWarnings(library, data(many.slice(0, 10), many, { owner: "you", exportedAt: "2026-01-01T00:00:00.000Z" })).join(" ");
    expect(warnings).toMatch(/@you.*older.*All time/);
  });
  it("warns when a first export only covers a recent period", () => {
    expect(exportWarnings(emptyLibrary(), data([], [], { following: people(["a"], "2026-11-01T00:00:00.000Z") })).join(" ")).toMatch(/All time/);
  });
});

it("changing a decision clears done, repeating it does not", () => {
  const done = markDone(decide({ username: "a", following: true, follower: false, pending: false }, "remove"), true);
  expect(decide(done, "remove").done).toBe(true);
  expect(decide(done, "mute").done).toBeUndefined();
});

describe("removing someone as a follower too", () => {
  const both = { username: "a", following: true, follower: true, pending: false };
  const lists = (following: string[], followers: string[]) =>
    ({ fileName: "x.zip", following: following.map((username) => ({ username })), followers: followers.map((username) => ({ username })) });
  const start = () => {
    const library = applyExport(emptyLibrary(), lists(["a"], ["a"]));
    return { ...library, accounts: { a: decide(library.accounts.a, "remove", true) } };
  };
  it("stays to do until both are gone", () => {
    const unfollowed = applyExport(start(), lists([], ["a"]));
    expect(accountsToDo(Object.values(unfollowed.accounts))).toHaveLength(1);
    const gone = applyExport(unfollowed, lists([], []));
    expect(gone.accounts.a.done).toBe(true);
    expect(gone.imports[0].changes?.completed).toEqual(["a"]);
    // They follow again later: that is a new decision.
    const back = applyExport(gone, lists([], ["a"])).accounts.a;
    expect([back.decision, back.removeFollower, back.done]).toEqual([undefined, undefined, undefined]);
  });
  it("is something new to do after a finished unfollow, and ends with another decision", () => {
    const done = markDone(decide(both, "remove"), true);
    const more = decide(done, "remove", true);
    expect(more).toMatchObject({ decision: "remove", removeFollower: true });
    expect(more.done).toBeUndefined();
    expect(decide(more, "keep").removeFollower).toBeUndefined();
  });
});
