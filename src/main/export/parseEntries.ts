import { Parser } from "htmlparser2";
import { parseUsername } from "../../shared/instagram";
import type { ExportEntry } from "../../shared/types";

/** Collects entries, dropping repeats of the same account. */
class Entries {
  private readonly found = new Map<string, ExportEntry>();
  private last?: ExportEntry;

  add(raw: string, date?: string): void {
    const username = parseUsername(raw);
    if (!username) return;
    this.last = this.found.get(username) ?? { username };
    if (date) this.last.date ??= date;
    this.found.set(username, this.last);
  }
  /** Dates follow the account they belong to. */
  dateForLast(date: string): void {
    if (this.last) this.last.date ??= date;
  }
  list(): ExportEntry[] {
    return [...this.found.values()];
  }
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "Dec 19, 2026 8:05 am". Other languages give undefined: the account still counts, only its date is unknown. */
export function parseExportDate(text: string): string | undefined {
  const match = /^([a-z]{3})[a-z]* (\d{1,2}), (\d{4}),? (\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]m)$/i.exec(text.trim());
  if (!match) return undefined;
  const month = MONTHS.indexOf(match[1].toLowerCase());
  if (month < 0) return undefined;
  const hour = (Number(match[4]) % 12) + (match[6].toLowerCase() === "pm" ? 12 : 0);
  return new Date(Date.UTC(Number(match[3]), month, Number(match[2]), hour, Number(match[5]))).toISOString();
}

/**
 * Instagram's HTML lists come in two layouts: profile links (following, followers), and
 * tables with Name / Username / URL rows (pending requests, close friends, favourites).
 */
export function parseHtmlEntries(html: string): ExportEntry[] {
  const entries = new Entries();
  let cellDepth = 0;
  let cell = "";
  let label = "";
  let text = "";
  const flushText = () => {
    const date = parseExportDate(text);
    if (date) entries.dateForLast(date);
    text = "";
  };
  const parser = new Parser({
    onopentag(name, attributes) {
      flushText();
      if (name === "tr") label = "";
      if (name === "td") { cellDepth++; cell = ""; }
      // Links inside tables are people's websites, not their profiles.
      if (name === "a" && !cellDepth && attributes.href) entries.add(attributes.href);
    },
    ontext(value) {
      if (cellDepth) cell += value;
      else text += value;
    },
    onclosetag(name) {
      flushText();
      if (name !== "td") return;
      cellDepth = Math.max(0, cellDepth - 1);
      if (!label) label = cell.trim();
      else if (label.toLowerCase() === "username") entries.add(cell);
    }
  });
  parser.end(html);
  return entries.list();
}

/** Same lists in Instagram's JSON format, found by shape because the wrapper keys differ per list. */
export function parseJsonEntries(json: string): ExportEntry[] {
  const entries = new Entries();
  const dateFrom = (seconds: unknown) => (typeof seconds === "number" && seconds > 0 ? new Date(seconds * 1000).toISOString() : undefined);
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (!node || typeof node !== "object") return;
    const item = node as Record<string, unknown>;
    if (Array.isArray(item.string_list_data)) {
      const data = (item.string_list_data[0] ?? {}) as Record<string, unknown>;
      const raw = [data.value, item.title, data.href].find((value) => typeof value === "string" && parseUsername(value));
      if (raw) entries.add(raw as string, dateFrom(data.timestamp));
      return;
    }
    if (Array.isArray(item.label_values)) {
      const row = (item.label_values as Record<string, unknown>[]).find((value) => String(value?.label).toLowerCase() === "username");
      if (typeof row?.value === "string") entries.add(row.value, dateFrom(item.timestamp));
      return;
    }
    Object.values(item).forEach(visit);
  };
  visit(JSON.parse(json));
  return entries.list();
}
