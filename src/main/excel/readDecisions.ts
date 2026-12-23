import path from "node:path";
import type ExcelJS from "exceljs";
import { parseUsername } from "../../shared/instagram";
import type { Decision } from "../../shared/types";
import { readWorkbook } from "./workbookReader";

export interface WorkbookRow {
  username: string;
  decision?: Decision;
  done: boolean;
  note?: string;
}

export interface WorkbookContent {
  fileName: string;
  columns: string[];
  column: number;
  rows: WorkbookRow[];
  warnings: string[];
}

const key = (text: string) => text.trim().toLowerCase().replace(/[\s_-]+/g, "");
const USERNAME_HEADERS = new Set(["username", "user", "handle", "account", "instagramusername"]);
const DECISION_HEADERS = new Set(["triagestatus", "decision", "review", "choice", "action"]);
const DONE_HEADERS = new Set(["done", "completed", "actiondone"]);
const OTHER_HEADERS = new Set([
  "name", "fullname", "displayname", "link", "url", "href", "profile", "profileurl", "profilelink", "instagram", "instagramurl",
  "following", "followers", "followedon", "date", "status", "note", "notes"
]);
const isKnownHeader = (text: string) => [USERNAME_HEADERS, DECISION_HEADERS, DONE_HEADERS, OTHER_HEADERS].some((set) => set.has(key(text)));
const isLink = (text: string) => /instagram\.com\//i.test(text) && parseUsername(text) !== null;

/** Reads accounts and decisions from the first sheet. The workbook is never changed. */
export async function readDecisions(filePath: string, chosenColumn?: number): Promise<WorkbookContent> {
  const sheet = (await readWorkbook(filePath)).worksheets[0];
  if (!sheet) throw new Error("This workbook has no sheets.");
  const table = readTable(sheet);
  if (!table.length) throw new Error("The first sheet of this workbook is empty.");
  const width = table.reduce((max, row) => Math.max(max, row.length), 0);
  const cell = (row: string[], column: number) => row[column] ?? "";

  const first = table[0];
  const knownHeader = first.some(isKnownHeader);
  const find = (names: Set<string>) => (knownHeader ? first.findIndex((text) => names.has(key(text))) : -1);
  const decisionColumn = find(DECISION_HEADERS);
  const doneColumn = find(DONE_HEADERS);
  const body = knownHeader ? table.slice(1) : table;
  const column = chosenColumn ?? guessColumn(body, width, [decisionColumn, doneColumn], (c) => knownHeader && USERNAME_HEADERS.has(key(cell(first, c))));
  if (!Number.isInteger(column) || column < 0 || column >= width) throw new Error("Choose the column that holds the usernames.");

  // A first row that cannot be a username ("My accounts") is a header even when its words are unknown.
  const hasHeader = knownHeader || parseUsername(cell(first, column)) === null;
  const rows = new Map<string, WorkbookRow>();
  let unreadable = 0;
  for (const row of hasHeader ? table.slice(1) : table) {
    const raw = cell(row, column);
    if (!raw) continue;
    const username = parseUsername(raw);
    if (!username) { unreadable++; continue; }
    const text = decisionColumn >= 0 ? cell(row, decisionColumn) : "";
    const decision = readDecision(text);
    const done = decision !== undefined && doneColumn >= 0 && /^(true|yes|1|done|completed|✓|✔)$/i.test(cell(row, doneColumn));
    const entry: WorkbookRow = { username, decision, done, note: text && !decision ? text : undefined };
    const earlier = rows.get(username);
    if (!earlier || (!earlier.decision && decision)) rows.set(username, entry);
  }

  const warnings: string[] = [];
  if (!hasHeader) warnings.push(`This sheet has no header row, so the first row (${cell(first, column)}) is counted as an account.`);
  if (unreadable) warnings.push(`${unreadable} ${unreadable === 1 ? "row does" : "rows do"} not contain a username and will be left out.`);
  if (!rows.size) warnings.push("No usernames found in this column. Choose another one.");
  return {
    fileName: path.basename(filePath),
    columns: Array.from({ length: width }, (_, i) => (hasHeader && cell(first, i)) || `Column ${i + 1}`),
    column, rows: [...rows.values()], warnings
  };
}

function readTable(sheet: ExcelJS.Worksheet): string[][] {
  const table: string[][] = [];
  sheet.eachRow((row) => {
    const cells: string[] = [];
    row.eachCell((cell, column) => { cells[column - 1] = (cell.text ?? "").trim(); });
    const filled = Array.from(cells, (text) => text ?? "");
    if (filled.some(Boolean)) table.push(filled);
  });
  return table;
}

function readDecision(text: string): Decision | undefined {
  const value = text.toLowerCase();
  if (value === "unfollow") return "remove";
  return value === "keep" || value === "remove" || value === "mute" ? value : undefined;
}

/** Profile links are the surest sign, then a "Username" header, then values that look like usernames. */
function guessColumn(rows: string[][], width: number, excluded: number[], hasUsernameHeader: (column: number) => boolean): number {
  let best = 0;
  let bestScore = -1;
  for (let column = 0; column < width; column++) {
    if (excluded.includes(column)) continue;
    const values = rows.map((row) => row[column] ?? "").filter(Boolean);
    const total = Math.max(values.length, 1);
    const links = values.filter(isLink).length / total;
    const names = new Set(values.filter((value) => parseUsername(value) !== null && !/^\d+$/.test(value))).size / total;
    const score = links * 3 + (hasUsernameHeader(column) ? 2.5 : 0) + names * 0.5;
    if (score > bestScore) { best = column; bestScore = score; }
  }
  return best;
}
