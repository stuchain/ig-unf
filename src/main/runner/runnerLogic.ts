import type { FollowerRow, RunnerSession, TriageDecision, TriageStatus } from "../../shared/types";

/** First data row index (0-based) that still has no TriageStatus in Excel (`pending`). */
export function findFirstPendingRowIndex(rows: FollowerRow[]): number {
  const i = rows.findIndex((r) => r.status === "pending");
  return i === -1 ? rows.length : i;
}

/** Smallest index `i >= startIndex` with `pending` status, or `rows.length` if none. */
export function findNextPendingRowIndex(rows: FollowerRow[], startIndex: number): number {
  for (let i = Math.max(0, startIndex); i < rows.length; i++) {
    if (rows[i].status === "pending") return i;
  }
  return rows.length;
}

/**
 * Point `currentIndex` at the first pending row after reloading statuses from the workbook.
 * Sets state to `completed` if every row is decided; otherwise `ready` so the user starts with Run.
 */
export function applyPendingCursor(session: RunnerSession, nowIso = new Date().toISOString()): void {
  session.currentIndex = findFirstPendingRowIndex(session.rows);
  session.updatedAt = nowIso;
  if (session.currentIndex >= session.rows.length) {
    session.state = "completed";
  } else {
    session.state = "ready";
  }
}

/**
 * Marks the currently selected row with the provided status and updates `session.updatedAt`.
 */
export function markCurrentRow(session: RunnerSession, status: TriageStatus, nowIso = new Date().toISOString()): void {
  const row = session.rows[session.currentIndex];
  if (!row) return;
  row.status = status;
  session.updatedAt = nowIso;
}

/**
 * Embedded / runner: mark current row in progress and set session running.
 * Returns false when there is no current row (completed).
 */
export function searchCurrentForEmbedded(session: RunnerSession, nowIso = new Date().toISOString()): boolean {
  const row = session.rows[session.currentIndex];
  if (!row) {
    session.state = "completed";
    session.updatedAt = nowIso;
    return false;
  }

  if (row.status === "pending") row.status = "in_progress";
  session.state = "running";
  session.updatedAt = nowIso;
  return true;
}

/**
 * After a triage decision: mark row, advance index, prepare next row.
 * Returns true if another row remains to show.
 */
export function advanceAfterDecision(session: RunnerSession, decision: TriageDecision, nowIso = new Date().toISOString()): boolean {
  const row = session.rows[session.currentIndex];
  if (row) {
    if (row.status !== decision) row.done = false;
    row.decisionText = decision;
  }
  markCurrentRow(session, decision, nowIso);
  session.currentIndex = findNextPendingRowIndex(session.rows, session.currentIndex + 1);

  if (session.currentIndex >= session.rows.length) {
    session.state = "completed";
    session.updatedAt = nowIso;
    return false;
  }

  return searchCurrentForEmbedded(session, nowIso);
}

export function rowAt(session: RunnerSession, index: number): FollowerRow | undefined {
  return session.rows[index];
}

/** Advance without writing Excel (row left unchanged on disk). */
export function advanceSkip(session: RunnerSession, nowIso = new Date().toISOString()): boolean {
  const cur = session.rows[session.currentIndex];
  if (cur?.status === "in_progress") cur.status = "pending";
  session.currentIndex = findNextPendingRowIndex(session.rows, session.currentIndex + 1);
  session.updatedAt = nowIso;

  if (session.currentIndex >= session.rows.length) {
    session.state = "completed";
    return false;
  }

  return searchCurrentForEmbedded(session, nowIso);
}

export function selectAccount(session: RunnerSession, index: number): void {
  if (!Number.isInteger(index) || !session.rows[index]) throw new Error("Account not found.");
  const previous = session.rows[session.currentIndex];
  if (previous?.status === "in_progress") previous.status = "pending";
  session.currentIndex = index;
  searchCurrentForEmbedded(session);
}
