import { describe, expect, it } from "vitest";
import { computeProgress } from "./progress";
import type { FollowerRow, RunnerSession } from "./types";

function sessionWith(rows: FollowerRow[]): RunnerSession {
  return {
    id: "1",
    xlsxPath: "/x.xlsx",
    sheetName: "S",
    usernameColIndex: 0,
    browser: "embedded",
    rows,
    currentIndex: 0,
    fileSnapshot: { mtimeMs: 1, size: 1 },
    rowCountSnapshot: rows.length,
    startedAt: "",
    updatedAt: "",
    state: "running"
  };
}

describe("computeProgress", () => {
  it("returns zeros for null session", () => {
    expect(computeProgress(null).total).toBe(0);
  });

  it("counts decided vs pending", () => {
    const rows: FollowerRow[] = [
      { index: 0, sheetRow: 2, handle: "a", profileUrl: "", status: "keep" },
      { index: 1, sheetRow: 3, handle: "b", profileUrl: "", status: "pending" }
    ];
    const p = computeProgress(sessionWith(rows));
    expect(p.decided).toBe(1);
    expect(p.pending).toBe(1);
    expect(p.percent).toBe(50);
  });

  it("counts prior as decided", () => {
    const rows: FollowerRow[] = [
      { index: 0, sheetRow: 2, handle: "a", profileUrl: "", status: "prior" },
      { index: 1, sheetRow: 3, handle: "b", profileUrl: "", status: "pending" }
    ];
    const p = computeProgress(sessionWith(rows));
    expect(p.prior).toBe(1);
    expect(p.decided).toBe(1);
    expect(p.pending).toBe(1);
    expect(p.percent).toBe(50);
  });
});
