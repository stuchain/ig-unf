import { describe, expect, it } from "vitest";
import {
  advanceAfterDecision,
  advanceSkip,
  applyPendingCursor,
  findFirstPendingRowIndex,
  searchCurrentForEmbedded
} from "./runnerLogic";
import type { FollowerRow, RunnerSession } from "../../shared/types";

function makeSession(rows: FollowerRow[]): RunnerSession {
  return {
    id: "1",
    xlsxPath: "/tmp/t.xlsx",
    sheetName: "Sheet1",
    usernameColIndex: 0,
    browser: "embedded",
    rows,
    currentIndex: 0,
    fileSnapshot: { mtimeMs: 1, size: 2 },
    rowCountSnapshot: rows.length,
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    state: "ready"
  };
}

describe("searchCurrentForEmbedded", () => {
  it("marks in_progress when a row exists", () => {
    const rows: FollowerRow[] = [
      { index: 0, sheetRow: 2, handle: "a", profileUrl: "https://www.instagram.com/a/", status: "pending" }
    ];
    const session = makeSession(rows);
    const ok = searchCurrentForEmbedded(session, "2020-01-01T00:00:00.000Z");
    expect(ok).toBe(true);
    expect(session.state).toBe("running");
    expect(rows[0].status).toBe("in_progress");
  });

  it("completes when no row", () => {
    const session = makeSession([]);
    const ok = searchCurrentForEmbedded(session);
    expect(ok).toBe(false);
    expect(session.state).toBe("completed");
  });
});

describe("advanceAfterDecision", () => {
  it("marks decision and moves to next row", () => {
    const rows: FollowerRow[] = [
      { index: 0, sheetRow: 2, handle: "a", profileUrl: "https://www.instagram.com/a/", status: "in_progress" },
      { index: 1, sheetRow: 3, handle: "b", profileUrl: "https://www.instagram.com/b/", status: "pending" }
    ];
    const session = makeSession(rows);
    const more = advanceAfterDecision(session, "keep");
    expect(more).toBe(true);
    expect(rows[0].status).toBe("keep");
    expect(session.currentIndex).toBe(1);
    expect(rows[1].status).toBe("in_progress");
    expect(session.state).toBe("running");
  });

  it("completes on last row", () => {
    const rows: FollowerRow[] = [
      { index: 0, sheetRow: 2, handle: "a", profileUrl: "https://www.instagram.com/a/", status: "in_progress" }
    ];
    const session = makeSession(rows);
    const more = advanceAfterDecision(session, "remove");
    expect(more).toBe(false);
    expect(rows[0].status).toBe("remove");
    expect(session.state).toBe("completed");
  });
});

describe("findFirstPendingRowIndex", () => {
  it("returns first pending index", () => {
    const rows: FollowerRow[] = [
      { index: 0, sheetRow: 2, handle: "a", profileUrl: "", status: "keep" },
      { index: 1, sheetRow: 3, handle: "b", profileUrl: "", status: "pending" },
      { index: 2, sheetRow: 4, handle: "c", profileUrl: "", status: "pending" }
    ];
    expect(findFirstPendingRowIndex(rows)).toBe(1);
  });

  it("skips prior (non-standard TriageStatus text)", () => {
    const rows: FollowerRow[] = [
      { index: 0, sheetRow: 2, handle: "a", profileUrl: "", status: "prior" },
      { index: 1, sheetRow: 3, handle: "b", profileUrl: "", status: "pending" }
    ];
    expect(findFirstPendingRowIndex(rows)).toBe(1);
  });

  it("returns length when none pending", () => {
    const rows: FollowerRow[] = [
      { index: 0, sheetRow: 2, handle: "a", profileUrl: "", status: "mute" }
    ];
    expect(findFirstPendingRowIndex(rows)).toBe(1);
  });
});

describe("applyPendingCursor", () => {
  it("jumps past decided rows and sets ready", () => {
    const rows: FollowerRow[] = [
      { index: 0, sheetRow: 2, handle: "a", profileUrl: "", status: "keep" },
      { index: 1, sheetRow: 3, handle: "b", profileUrl: "", status: "pending" }
    ];
    const session = makeSession(rows);
    session.state = "running";
    session.currentIndex = 0;
    applyPendingCursor(session);
    expect(session.currentIndex).toBe(1);
    expect(session.state).toBe("ready");
  });
});

describe("advanceSkip", () => {
  it("advances without changing prior row status", () => {
    const rows: FollowerRow[] = [
      { index: 0, sheetRow: 2, handle: "a", profileUrl: "https://www.instagram.com/a/", status: "in_progress" },
      { index: 1, sheetRow: 3, handle: "b", profileUrl: "https://www.instagram.com/b/", status: "pending" }
    ];
    const session = makeSession(rows);
    const more = advanceSkip(session);
    expect(more).toBe(true);
    expect(rows[0].status).toBe("in_progress");
    expect(session.currentIndex).toBe(1);
    expect(rows[1].status).toBe("in_progress");
  });
});
