import { describe, expect, it } from "vitest";
import {
  advanceAfterDecision,
  advanceSkip,
  applyPendingCursor,
  findFirstPendingRowIndex,
  findNextPendingRowIndex,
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

  it("skips already-decided rows and lands on next pending", () => {
    const rows: FollowerRow[] = [
      { index: 0, sheetRow: 2, handle: "a", profileUrl: "https://www.instagram.com/a/", status: "in_progress" },
      { index: 1, sheetRow: 3, handle: "b", profileUrl: "https://www.instagram.com/b/", status: "keep" },
      { index: 2, sheetRow: 4, handle: "c", profileUrl: "https://www.instagram.com/c/", status: "pending" }
    ];
    const session = makeSession(rows);
    session.currentIndex = 0;
    const more = advanceAfterDecision(session, "mute");
    expect(more).toBe(true);
    expect(rows[0].status).toBe("mute");
    expect(session.currentIndex).toBe(2);
    expect(rows[2].status).toBe("in_progress");
    expect(session.state).toBe("running");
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

describe("findNextPendingRowIndex", () => {
  it("returns first pending at or after startIndex", () => {
    const rows: FollowerRow[] = [
      { index: 0, sheetRow: 2, handle: "a", profileUrl: "", status: "keep" },
      { index: 1, sheetRow: 3, handle: "b", profileUrl: "", status: "pending" },
      { index: 2, sheetRow: 4, handle: "c", profileUrl: "", status: "pending" }
    ];
    expect(findNextPendingRowIndex(rows, 0)).toBe(1);
    expect(findNextPendingRowIndex(rows, 1)).toBe(1);
    expect(findNextPendingRowIndex(rows, 2)).toBe(2);
  });

  it("returns length when no pending from startIndex", () => {
    const rows: FollowerRow[] = [
      { index: 0, sheetRow: 2, handle: "a", profileUrl: "", status: "pending" },
      { index: 1, sheetRow: 3, handle: "b", profileUrl: "", status: "keep" }
    ];
    expect(findNextPendingRowIndex(rows, 2)).toBe(2);
  });
});

describe("advanceSkip", () => {
  it("resets in_progress to pending and moves to next pending row", () => {
    const rows: FollowerRow[] = [
      { index: 0, sheetRow: 2, handle: "a", profileUrl: "https://www.instagram.com/a/", status: "in_progress" },
      { index: 1, sheetRow: 3, handle: "b", profileUrl: "https://www.instagram.com/b/", status: "pending" }
    ];
    const session = makeSession(rows);
    const more = advanceSkip(session);
    expect(more).toBe(true);
    expect(rows[0].status).toBe("pending");
    expect(session.currentIndex).toBe(1);
    expect(rows[1].status).toBe("in_progress");
  });

  it("skips already-decided rows after skip", () => {
    const rows: FollowerRow[] = [
      { index: 0, sheetRow: 2, handle: "a", profileUrl: "https://www.instagram.com/a/", status: "in_progress" },
      { index: 1, sheetRow: 3, handle: "b", profileUrl: "https://www.instagram.com/b/", status: "keep" },
      { index: 2, sheetRow: 4, handle: "c", profileUrl: "https://www.instagram.com/c/", status: "pending" }
    ];
    const session = makeSession(rows);
    session.currentIndex = 0;
    const more = advanceSkip(session);
    expect(more).toBe(true);
    expect(rows[0].status).toBe("pending");
    expect(session.currentIndex).toBe(2);
    expect(rows[2].status).toBe("in_progress");
  });
});
