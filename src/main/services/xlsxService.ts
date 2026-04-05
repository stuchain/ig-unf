import fs from "node:fs/promises";
import ExcelJS from "exceljs";
import { buildInstagramProfileUrl } from "../../shared/instagramUrl";
import type { FileSnapshot, FollowerRow, TriageDecision, XlsxPreview } from "../../shared/types";

export const TRIAGE_STATUS_HEADER = "TriageStatus";

const FILL: Record<TriageDecision, string> = {
  keep: "FFC6EFCE",
  remove: "FFFFC7CE",
  mute: "FFFFEB9C"
};

export async function getFileSnapshot(filePath: string): Promise<FileSnapshot> {
  const stat = await fs.stat(filePath);
  return { mtimeMs: stat.mtimeMs, size: stat.size };
}

function maxUsedColumn(ws: ExcelJS.Worksheet): number {
  let max = ws.actualColumnCount || 0;
  ws.getRow(1).eachCell({ includeEmpty: false }, (_cell, colNumber) => {
    if (colNumber > max) max = colNumber;
  });
  return Math.max(max, 1);
}

function findTriageColumn(ws: ExcelJS.Worksheet): number | null {
  let found: number | null = null;
  ws.getRow(1).eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const v = String(cell.value ?? "")
      .trim()
      .toLowerCase();
    if (v === TRIAGE_STATUS_HEADER.toLowerCase()) {
      found = colNumber;
    }
  });
  return found;
}

function applyFill(cell: ExcelJS.Cell, argb: string): void {
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb }
  };
}

/**
 * Reads workbook metadata and headers from the first sheet (row 1 = headers).
 */
export async function parseXlsxPreview(filePath: string): Promise<XlsxPreview> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  const ws = wb.worksheets[0];
  if (!ws) {
    throw new Error("The workbook has no worksheets.");
  }

  const warnings: string[] = [];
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
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  const ws = wb.getWorksheet(sheetName) ?? wb.worksheets[0];
  if (!ws) {
    throw new Error("Worksheet not found.");
  }

  const warnings: string[] = [];
  const excelCol = usernameColIndex + 1;
  const triageCol = findTriageColumn(ws);
  const rows: FollowerRow[] = [];
  let index = 0;

  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const raw = row.getCell(excelCol).text?.trim() ?? "";
    if (!raw) return;

    let status: FollowerRow["status"] = "pending";
    if (triageCol) {
      const raw = row.getCell(triageCol).text?.trim() ?? "";
      if (raw) {
        const t = raw.toLowerCase();
        if (t === "keep" || t === "remove" || t === "mute") {
          status = t;
        } else {
          status = "prior";
        }
      }
    }

    const profileUrl = buildInstagramProfileUrl(raw);
    rows.push({
      index: index++,
      sheetRow: rowNumber,
      handle: raw,
      profileUrl,
      status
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
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(filePath);
  const ws = wb.getWorksheet(sheetName);
  if (!ws) {
    throw new Error(`Worksheet "${sheetName}" not found.`);
  }

  const dataRow = ws.getRow(sheetRow);
  const argb = FILL[decision];
  let maxCol = maxUsedColumn(ws);

  for (let c = 1; c <= maxCol; c++) {
    applyFill(dataRow.getCell(c), argb);
  }

  let triageCol = findTriageColumn(ws);
  if (!triageCol) {
    triageCol = maxCol + 1;
    ws.getRow(1).getCell(triageCol).value = TRIAGE_STATUS_HEADER;
    maxCol = triageCol;
  }

  const statusCell = dataRow.getCell(triageCol);
  statusCell.value = decision;
  applyFill(statusCell, argb);

  await wb.xlsx.writeFile(filePath);
}

export function fileSnapshotMismatch(snapshot: FileSnapshot, current: FileSnapshot): boolean {
  return snapshot.mtimeMs !== current.mtimeMs || snapshot.size !== current.size;
}
