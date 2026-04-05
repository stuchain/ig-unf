import type { ProgressSummary, RunnerSession } from "./types";

function countDecided(session: RunnerSession): { decided: number; keep: number; remove: number; mute: number; prior: number } {
  let keep = 0;
  let remove = 0;
  let mute = 0;
  let prior = 0;
  for (const row of session.rows) {
    if (row.status === "keep") keep += 1;
    else if (row.status === "remove") remove += 1;
    else if (row.status === "mute") mute += 1;
    else if (row.status === "prior") prior += 1;
  }
  return { decided: keep + remove + mute + prior, keep, remove, mute, prior };
}

export function computeProgress(current: RunnerSession | null): ProgressSummary {
  if (!current) {
    return { total: 0, decided: 0, keep: 0, remove: 0, mute: 0, prior: 0, pending: 0, percent: 0 };
  }
  const total = current.rows.length;
  const { decided, keep, remove, mute, prior } = countDecided(current);
  const pending = Math.max(0, total - decided);
  const percent = total ? Math.round((decided / total) * 100) : 0;
  return { total, decided, keep, remove, mute, prior, pending, percent };
}
