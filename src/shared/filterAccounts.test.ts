import { describe, expect, it } from "vitest";
import { filterAccounts } from "./filterAccounts";
import type { FollowerRow } from "./types";

const rows: FollowerRow[] = [
  { index: 0, sheetRow: 2, handle: "Alpha", profileUrl: "https://www.instagram.com/alpha/", status: "in_progress" },
  { index: 1, sheetRow: 3, handle: "beta", profileUrl: "https://www.instagram.com/beta/", status: "mute", done: false },
  { index: 2, sheetRow: 4, handle: "gamma", profileUrl: "https://www.instagram.com/gamma/", status: "remove", done: true }
];
describe("account filters", () => {
  it("searches case-insensitively and accepts @handles", () => expect(filterAccounts(rows, "@ALPHA", "all")).toEqual([rows[0]]));
  it("includes the current undecided account", () => expect(filterAccounts(rows, "", "pending")).toEqual([rows[0]]));
  it("separates unfinished actions and completion", () => {
    expect(filterAccounts(rows, "", "todo")).toEqual([rows[1]]);
    expect(filterAccounts(rows, "", "done")).toEqual([rows[2]]);
    expect(filterAccounts(rows, "beta", "remove")).toEqual([]);
  });
});
