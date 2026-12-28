import { describe, expect, it } from "vitest";
import { importHistory } from "./history";
import { applyExport, emptyLibrary } from "./library";
import type { ExportData, Library } from "./types";

const people = (names: string) => (names ? names.split(" ").map((username) => ({ username })) : []);
const add = (library: Library, day: string, following: string, followers: string, extra: Partial<ExportData> = {}): Library =>
  applyExport(library, { fileName: `${day}.zip`, exportedAt: `2026-${day}T10:00:00.000Z`, following: people(following), followers: people(followers), ...extra }, new Date(`2026-${day}T12:00:00.000Z`));
const short = (library: Library) => importHistory(library).map(({ date, following, followers, changes }) =>
  [date.slice(5, 10), following, followers, changes && `+${changes.newFollowers} -${changes.lostFollowers} +${changes.newFollowing} -${changes.noLongerFollowing}`]);

describe("importHistory", () => {
  it("lists every import from old to new, with who came and went", () => {
    expect(importHistory(emptyLibrary())).toEqual([]);
    let library = add(emptyLibrary(), "01-10", "a b", "b c");
    library = add(library, "02-10", "a b n", "b d");
    library = add(library, "03-10", "a n", "b c d");
    expect(short(library)).toEqual([["01-10", 2, 2, undefined], ["02-10", 3, 2, "+d -c +n -"], ["03-10", 2, 3, "+c - + -b"]]);
  });
  it("puts an older export that was imported later in its own place", () => {
    let library = add(emptyLibrary(), "01-10", "", "a b");
    library = add(library, "03-10", "", "a b c d");
    library = add(library, "02-10", "", "a c");
    expect(short(library)).toEqual([["01-10", 0, 2, undefined], ["02-10", 0, 2, "+c -b + -"], ["03-10", 0, 4, "+b,d - + -"]]);
  });
  it("counts a day once, so a corrected export replaces the incomplete one", () => {
    let library = add(emptyLibrary(), "01-10", "", "a b c");
    library = add(library, "02-10", "", "a");
    library = add(library, "02-10", "", "a b d");
    expect(short(library)).toEqual([["01-10", 0, 3, undefined], ["02-10", 0, 3, "+d -c + -"]]);
  });
  it("goes by the days of this computer, like the dates on screen", () => {
    const at = (library: Library, hour: number, followers: string) =>
      add(library, "02-10", "", followers, { exportedAt: new Date(2026, 1, 10, hour).toISOString() });
    // Early and late on one day here can be two days in Greenwich, whichever side of it you live on.
    const library = at(at(at(add(emptyLibrary(), "01-10", "", "a"), 0, "a b"), 12, "a b c"), 23, "a b c d");
    expect(importHistory(library).map(({ followers }) => followers)).toEqual([1, 4]);
  });
  it("leaves out exports of another account", () => {
    let library = add(emptyLibrary(), "01-10", "", "a b", { owner: "me" });
    library = add(library, "02-10", "", "x y z", { owner: "other" });
    library = add(library, "03-10", "", "a c", { owner: "me" });
    expect(short(library)).toEqual([["01-10", 0, 2, undefined], ["03-10", 0, 2, "+c -b + -"]]);
  });
  it("keeps more than the last 20 imports", () => {
    let library = emptyLibrary();
    for (let day = 1; day <= 28; day++) library = add(library, `01-${String(day).padStart(2, "0")}`, "", "a");
    expect(importHistory(library)).toHaveLength(28);
  });
});
