import type { FollowerRow } from "./types";

export function filterAccounts(rows: FollowerRow[], query: string, filter: string): FollowerRow[] {
  const needle = query.trim().replace(/^@/, "").toLowerCase();
  return rows.filter((row) => {
    if (needle && !row.handle.toLowerCase().includes(needle) && !row.profileUrl.toLowerCase().includes(needle)) return false;
    if (filter === "all") return true;
    if (filter === "pending") return row.status === "pending" || row.status === "in_progress";
    if (filter === "done") return Boolean(row.done);
    if (filter === "todo") return ["remove", "mute"].includes(row.status) && !row.done;
    return row.status === filter;
  });
}
