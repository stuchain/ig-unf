import fs from "node:fs/promises";
import ExcelJS from "exceljs";
import { readWorkbook } from "./workbookReader";
import { saveWorkbook } from "./workbookSafety";
import { buildInstagramProfileUrl } from "../../shared/instagramUrl";
import type { FileSnapshot, FollowerRow, TriageDecision, XlsxPreview } from "../../shared/types";

export const TRIAGE_STATUS_HEADER = "TriageStatus";

const FILL: Record<TriageDecision, string> = {
  keep: "FFC6EFCE",
  remove: "FFFFC7CE",
  mute: "FFFFEB9C"
};

/** Full-row background for rows without a standard keep/remove/mute status. */
const FILL_WHITE = "FFFFFFFF";

function normalizeHeaderKey(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, "");
}

/** Header row text (row 1) that we treat as the triage / decision column. */
const TRIAGE_HEADER_KEYS = new Set([
  "triagestatus",
  "decision",
  "review",
  "choice",
  "action"
]);

export async function getFileSnapshot(filePath: string): Promise<FileSnapshot> {
  const stat = await fs.stat(filePath);
  return { mtimeMs: stat.mtimeMs, size: stat.size };
}

/** Excel 2007+ column limit — avoids runaway loops if dimensions are corrupt. */
const XLSX_MAX_COLUMN = 16384;

function maxUsedColumn(ws: ExcelJS.Worksheet): number {
  let max = ws.actualColumnCount || 0;
  ws.getRow(1).eachCell({ includeEmpty: false }, (_cell, colNumber) => {
    if (colNumber > max) max = colNumber;
  });
  return Math.min(Math.max(max, 1), XLSX_MAX_COLUMN);
}

/** Same resolution as row loading: exact name, case-insensitive name, then first sheet. */
function resolveWorksheet(wb: ExcelJS.Workbook, sheetName: string): ExcelJS.Worksheet | undefined {
  const trimmed = sheetName?.trim();
  if (trimmed) {
    const direct = wb.getWorksheet(trimmed);
    if (direct) return direct;
    const lower = trimmed.toLowerCase();
    const found = wb.worksheets.find((w) => w.name.toLowerCase() === lower);
    if (found) return found;
  }
  return wb.worksheets[0];
}

/** Headerless exports get a header in memory, persisted with the first normal save.
 * Every read uses this layout so preview, session row numbers, and decisions agree.
 */
async function readFollowerWorkbook(filePath: string, sheetName = "") {
  const wb = await readWorkbook(filePath);
  const ws = resolveWorksheet(wb, sheetName);
  if (!ws) throw new Error("The workbook has no worksheets.");
  const firstRow = ws.getRow(1);
  const values = Array.from({ length: maxUsedColumn(ws) }, (_, i) => firstRow.getCell(i + 1).text.trim());
  const isProfileUrl = (value: string) => /^https?:\/\/(?:www\.)?instagram\.com\/(?:_u\/)?[\w.]+\/?(?:[?#].*)?$/i.test(value);
  const hasHeader = values.some((value) => /^(username|user|handle|instagramusername|instagramurl|profileurl)$/.test(normalizeHeaderKey(value)));
  const addedHeaders = !hasHeader && values.some((value) => isProfileUrl(value) || /^@[\w.]+$/.test(value));
  if (addedHeaders) {
    const profileHandles = values.filter(isProfileUrl).map((value) => buildInstagramProfileUrl(value));
    const headers = values.map((value, i) => {
      if (isProfileUrl(value)) return "Instagram URL";
      if (/^@[\w.]+$/.test(value) || (value && profileHandles.includes(buildInstagramProfileUrl(value)))) return "Username";
      return `Column ${i + 1}`;
    });
    ws.spliceRows(1, 0, headers);
  }
  return { wb, ws, addedHeaders };
}

/** Rightmost column that has any cell data on the sheet (covers wide tables beyond sparse headers). */
function getSheetPaintColumnCount(ws: ExcelJS.Worksheet): number {
  const raw = ws.dimensions.right;
  const dim = typeof raw === "number" && Number.isFinite(raw) && raw >= 1 ? raw : 1;
  return Math.min(Math.max(1, dim, maxUsedColumn(ws)), XLSX_MAX_COLUMN);
}

/** Last row index to scan (dimensions after load, else last materialized row). */
function getSheetLastDataRowNumber(ws: ExcelJS.Worksheet): number {
  const bottom = ws.dimensions?.bottom;
  if (typeof bottom === "number" && Number.isFinite(bottom) && bottom >= 2) {
    return Math.min(bottom, 1_000_000);
  }
  return ws.lastRow?.number ?? 2;
}

function findTriageColumn(ws: ExcelJS.Worksheet): number | null {
  let found: number | null = null;
  ws.getRow(1).eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const key = normalizeHeaderKey(cell.text);
    if (TRIAGE_HEADER_KEYS.has(key)) {
      found = colNumber;
    }
  });
  return found;
}

function findDoneColumn(ws: ExcelJS.Worksheet): number | null {
  let found: number | null = null;
  ws.getRow(1).eachCell((cell, col) => {
    if (["done", "completed", "actiondone"].includes(normalizeHeaderKey(cell.text))) found = col;
  });
  return found;
}

function readStatus(text: string): FollowerRow["status"] {
  const value = text.trim().toLowerCase();
  if (value === "unfollow") return "remove";
  if (value === "keep" || value === "remove" || value === "mute") return value;
  return value ? "prior" : "pending";
}

function applyFill(cell: ExcelJS.Cell, argb: string): void {
  // Clone `style` so we never mutate a shared object from the xlsx parse. ExcelJS caches
  // style models by object identity in a WeakMap; in-place fill updates on shared refs
  // can serialize the wrong fill on some columns (seen on real workbooks).
  const s = cell.style;
  cell.style = {
    ...s,
    fill: {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb }
    }
  };
}

function paintRowCellsThroughColumn(dataRow: ExcelJS.Row, lastCol: number, argb: string): void {
  for (let c = 1; c <= lastCol; c++) {
    applyFill(dataRow.getCell(c), argb);
  }
}

/**
 * Tables, conditional formatting, and column/row default fills can make per-cell pattern fills
 * look inconsistent in Excel; strip them before we paint whole-row colors from TriageStatus.
 * `clearDataRowDefaultFills` only for full-sheet sync: clearing `row.fill` runs ExcelJS `_applyStyle`
 * on every cell in that row, which would wipe other rows if we did it during a single-row decision.
 */
function stripSheetFillOverrides(ws: ExcelJS.Worksheet, lastCol: number, clearDataRowDefaultFills: boolean): void {
  const tables = ws.getTables() as unknown as { name: string }[];
  for (const t of tables) {
    ws.removeTable(t.name);
  }
  ws.removeConditionalFormatting(undefined as never);

  const cap = Math.min(Math.max(1, lastCol), XLSX_MAX_COLUMN);
  for (let c = 1; c <= cap; c++) {
    const col = ws.getColumn(c);
    if (col.style?.fill) {
      delete col.style.fill;
    }
  }

  if (clearDataRowDefaultFills) {
    ws.eachRow((row, rowNumber) => {
      if (rowNumber >= 2 && row.fill) {
        // Row.fill setter clears row-level fill; ExcelJS types omit undefined.
        (row as { fill: unknown }).fill = undefined;
      }
    });
  }
}

function argbForTriageCellText(triageText: string): string {
  const t = readStatus(triageText);
  if (t === "keep" || t === "remove" || t === "mute") return FILL[t];
  return FILL_WHITE;
}

/**
 * Paints every data row (non-empty username): keep/remove/mute → row colors; empty or other TriageStatus → white.
 * Does not add a TriageStatus column or change cell values.
 */
export async function syncAllRowFillsFromTriageStatus(
  filePath: string,
  sheetName: string,
  usernameColIndex: number
): Promise<void> {
  const { wb, ws } = await readFollowerWorkbook(filePath, sheetName);
  if (!ws) {
    throw new Error("Worksheet not found.");
  }

  const excelCol = usernameColIndex + 1;
  const triageCol = findTriageColumn(ws);
  const paintW = getSheetPaintColumnCount(ws);
  const lastCol = triageCol ? Math.max(paintW, triageCol) : paintW;

  stripSheetFillOverrides(ws, lastCol, true);

  const maxRow = getSheetLastDataRowNumber(ws);
  for (let rowNumber = 2; rowNumber <= maxRow; rowNumber++) {
    const row = ws.getRow(rowNumber);
    const raw = row.getCell(excelCol).text?.trim() ?? "";
    if (!raw) continue;

    let argb = FILL_WHITE;
    if (triageCol) {
      const triageText = row.getCell(triageCol).text?.trim() ?? "";
      argb = argbForTriageCellText(triageText);
    }

    paintRowCellsThroughColumn(row, lastCol, argb);
  }

  await saveWorkbook(wb, filePath);
}

/**
 * Reads workbook metadata and headers from the first sheet (row 1 = headers).
 */
export async function parseXlsxPreview(filePath: string): Promise<XlsxPreview> {
  const { ws, addedHeaders } = await readFollowerWorkbook(filePath);
  if (!ws) {
    throw new Error("The workbook has no worksheets.");
  }

  const warnings: string[] = [];
  if (addedHeaders) warnings.push("This file has no header row. All profiles are included; column headers will be added when the workbook is saved.");
  const colCount = Math.max(maxUsedColumn(ws), 1);
  const headers: string[] = [];
  for (let c = 1; c <= colCount; c++) {
    const text = ws.getRow(1).getCell(c).text?.trim() ?? "";
    headers.push(text || `Column ${c}`);
  }

  if (headers.every((h) => /^Column \d+$/.test(h))) {
    warnings.push("Row 1 looks empty; using generic column names. Set a header row with a Username column for clarity.");
  }

  return {
    xlsxPath: filePath,
    sheetName: ws.name,
    headers,
    warnings
  };
}

/**
 * Loads follower rows from the first sheet; row 1 is headers, data from row 2.
 * `usernameColIndex` is 0-based against `headers` / Excel column order starting at A=0.
 */
export async function loadFollowerRows(filePath: string, sheetName: string, usernameColIndex: number): Promise<{ rows: FollowerRow[]; warnings: string[] }> {
  const { ws } = await readFollowerWorkbook(filePath, sheetName);
  if (!ws) {
    throw new Error("Worksheet not found.");
  }

  const warnings: string[] = [];
  const excelCol = usernameColIndex + 1;
  if (!Number.isInteger(usernameColIndex) || usernameColIndex < 0 || excelCol > maxUsedColumn(ws)) throw new Error("Select a valid username column.");
  const triageCol = findTriageColumn(ws);
  const doneCol = findDoneColumn(ws);
  const rows: FollowerRow[] = [];
  let index = 0;

  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const raw = row.getCell(excelCol).text?.trim() ?? "";
    if (!raw) return;

    const decisionText = triageCol ? row.getCell(triageCol).text.trim() : "";
    const status = readStatus(decisionText);
    const done = Boolean(doneCol && /^(true|yes|1|done|completed|✓|✔)$/i.test(row.getCell(doneCol).text.trim()));

    const profileUrl = buildInstagramProfileUrl(raw);
    rows.push({
      index: index++,
      sheetRow: rowNumber,
      handle: raw,
      profileUrl,
      status,
      decisionText,
      done
    });
  });

  if (rows.length === 0) {
    warnings.push("No data rows found (or the username column is empty).");
  }

  return { rows, warnings };
}

/**
 * Applies row background and TriageStatus for one sheet row, then saves the workbook in place.
 */
export async function applyDecisionToRow(filePath: string, sheetName: string, sheetRow: number, decision: TriageDecision): Promise<void> {
  const { wb, ws } = await readFollowerWorkbook(filePath, sheetName);
  if (!ws) {
    throw new Error(`Worksheet not found (tried "${sheetName}").`);
  }

  const dataRow = ws.getRow(sheetRow);
  if (!Number.isInteger(sheetRow) || sheetRow < 2 || sheetRow > ws.rowCount) throw new Error("Account row no longer exists.");
  if (!(decision in FILL)) throw new Error("Invalid decision.");
  const argb = FILL[decision];

  const paintW = getSheetPaintColumnCount(ws);
  let triageCol = findTriageColumn(ws);
  if (!triageCol) {
    triageCol = paintW + 1;
    ws.getRow(1).getCell(triageCol).value = TRIAGE_STATUS_HEADER;
  }

  const lastCol = Math.max(paintW, triageCol);
  stripSheetFillOverrides(ws, lastCol, false);
  paintRowCellsThroughColumn(dataRow, lastCol, argb);

  const statusCell = dataRow.getCell(triageCol);
  const previousDecision = readStatus(statusCell.text);
  statusCell.value = decision;
  applyFill(statusCell, argb);

  let doneCol = findDoneColumn(ws);
  if (!doneCol) {
    doneCol = Math.max(lastCol, maxUsedColumn(ws)) + 1;
    ws.getRow(1).getCell(doneCol).value = "Done";
  }
  // Changing the intended action requires a fresh completion confirmation.
  if (previousDecision !== decision) dataRow.getCell(doneCol).value = false;
  applyFill(dataRow.getCell(doneCol), argb);

  await saveWorkbook(wb, filePath);
}

export async function setRowDone(filePath: string, sheetName: string, sheetRow: number, done: boolean): Promise<void> {
  const { wb, ws } = await readFollowerWorkbook(filePath, sheetName);
  if (!Number.isInteger(sheetRow) || sheetRow < 2 || sheetRow > ws.rowCount) throw new Error("Account row no longer exists.");
  const triageCol = findTriageColumn(ws);
  const status = triageCol ? readStatus(ws.getRow(sheetRow).getCell(triageCol).text) : "pending";
  if (done && !["keep", "remove", "mute"].includes(status)) throw new Error("Choose a decision before marking it done.");
  const existingDoneCol = findDoneColumn(ws);
  const doneCol = existingDoneCol ?? maxUsedColumn(ws) + 1;
  if (!existingDoneCol) ws.getRow(1).getCell(doneCol).value = "Done";
  ws.getRow(sheetRow).getCell(doneCol).value = done;
  await saveWorkbook(wb, filePath);
}

export async function carryDecisions(filePath: string, sheetName: string, updates: { sheetRow: number; decisionText: string }[]): Promise<void> {
  if (!updates.length) return;
  const { wb, ws } = await readFollowerWorkbook(filePath, sheetName);
  const triageCol = findTriageColumn(ws) ?? maxUsedColumn(ws) + 1;
  ws.getRow(1).getCell(triageCol).value ||= TRIAGE_STATUS_HEADER;
  const doneCol = findDoneColumn(ws) ?? Math.max(triageCol, maxUsedColumn(ws)) + 1;
  ws.getRow(1).getCell(doneCol).value ||= "Done";
  const width = Math.max(doneCol, getSheetPaintColumnCount(ws));
  for (const update of updates) {
    const row = ws.getRow(update.sheetRow);
    if (row.getCell(triageCol).text.trim()) continue;
    row.getCell(triageCol).value = update.decisionText;
    row.getCell(doneCol).value = false;
    paintRowCellsThroughColumn(row, width, argbForTriageCellText(update.decisionText));
  }
  stripSheetFillOverrides(ws, width, false);
  await saveWorkbook(wb, filePath);
}

export async function previewWorkbook(filePath: string, sheetName?: string, usernameColIndex?: number): Promise<XlsxPreview> {
  const preview = await parseXlsxPreview(filePath);
  const inferred = preview.headers.findIndex((header) => /^(username|user|handle|instagramusername)$/.test(normalizeHeaderKey(header)));
  const urlColumn = preview.headers.findIndex((header) => /^(instagramurl|profileurl)$/.test(normalizeHeaderKey(header)));
  const column = usernameColIndex ?? (inferred >= 0 ? inferred : Math.max(0, urlColumn));
  const { rows, warnings } = await loadFollowerRows(filePath, sheetName ?? preview.sheetName, column);
  return { ...preview, sheetName: sheetName ?? preview.sheetName, usernameColIndex: column, rows, warnings: [...preview.warnings, ...warnings] };
}

export function fileSnapshotMismatch(snapshot: FileSnapshot, current: FileSnapshot): boolean {
  return snapshot.mtimeMs !== current.mtimeMs || snapshot.size !== current.size;
}
