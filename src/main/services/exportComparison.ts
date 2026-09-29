import type { ExportComparison, FollowerRow } from "../../shared/types";

/** Canonical profile identity; display names and row positions are never join keys. */
export function accountKey(row: FollowerRow): string {
  return row.profileUrl.replace(/\/+$/, "").toLowerCase();
}

export function compareExports(previous: FollowerRow[], current: FollowerRow[], previousPath: string) {
  const group = (rows: FollowerRow[]) => {
    const map = new Map<string, FollowerRow[]>();
    for (const row of rows) {
      const key = accountKey(row);
      const matches = map.get(key) ?? [];
      matches.push(row);
      map.set(key, matches);
    }
    return map;
  };
  const old = group(previous);
  const latest = group(current);
  const updates: { sheetRow: number; decisionText: string }[] = [];
  let conflictCount = 0;
  let sharedCount = 0;
  const duplicateKeys = new Set([...old, ...latest].filter(([, rows]) => rows.length > 1).map(([key]) => key));
  for (const [key, rows] of latest) {
    const source = old.get(key);
    if (!source) continue;
    sharedCount++;
    if (duplicateKeys.has(key)) continue;
    const from = source[0];
    const to = rows[0];
    const decisionText = from.decisionText || (["keep", "remove", "mute"].includes(from.status) ? from.status : "");
    if (!decisionText) continue;
    if (to.status === "pending") updates.push({ sheetRow: to.sheetRow, decisionText });
    else if (to.status !== from.status || (to.status === "prior" && to.decisionText !== decisionText)) conflictCount++;
  }
  const comparison: ExportComparison = {
    added: [...latest].filter(([key]) => !old.has(key)).map(([, rows]) => rows[0]),
    absent: [...old].filter(([key]) => !latest.has(key)).map(([, rows]) => rows[0]),
    sharedCount, carryCount: updates.length, conflictCount, duplicateCount: duplicateKeys.size, previousPath
  };
  return { comparison, updates };
}
