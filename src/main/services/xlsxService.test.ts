/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { applyDecisionToRow, loadFollowerRows, parseXlsxPreview, syncAllRowFillsFromTriageStatus } from "./xlsxService";

function patternArgb(fill: ExcelJS.Cell["fill"]): string | undefined {
  if (!fill || fill.type !== "pattern" || !("fgColor" in fill) || !fill.fgColor || !("argb" in fill.fgColor)) return undefined;
  return (fill.fgColor as { argb?: string }).argb?.toUpperCase();
}

describe("xlsxService integration", () => {
  it("round-trips preview, rows, and row coloring", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-"));
    const filePath = path.join(dir, "t.xlsx");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("S1");
    ws.getRow(1).getCell(1).value = "Username";
    ws.getRow(1).getCell(2).value = "Note";
    ws.getRow(2).getCell(1).value = "@alpha";
    ws.getRow(3).getCell(1).value = "beta";
    await wb.xlsx.writeFile(filePath);

    const preview = await parseXlsxPreview(filePath);
    expect(preview.headers[0]).toBe("Username");
    expect(preview.sheetName).toBe("S1");

    const { rows } = await loadFollowerRows(filePath, preview.sheetName, 0);
    expect(rows).toHaveLength(2);
    expect(rows[0].sheetRow).toBe(2);
    expect(rows[0].profileUrl).toContain("instagram.com/alpha");

    await applyDecisionToRow(filePath, preview.sheetName, 2, "keep");
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.readFile(filePath);
    const ws2 = wb2.getWorksheet("S1")!;
    const triageHeader = ws2.getRow(1).getCell(3).text;
    expect(triageHeader).toBe("TriageStatus");
    expect(ws2.getRow(2).getCell(3).text).toBe("keep");
  });

  it("applies decision fill across all used columns in the row", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-"));
    const filePath = path.join(dir, "wide.xlsx");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("S1");
    ws.getRow(1).getCell(1).value = "Username";
    ws.getRow(1).getCell(2).value = "Name";
    ws.getRow(1).getCell(3).value = "Extra";
    ws.getRow(2).getCell(1).value = "@wide";
    ws.getRow(2).getCell(2).value = "Wide User";
    ws.getRow(2).getCell(3).value = "x";
    await wb.xlsx.writeFile(filePath);

    await applyDecisionToRow(filePath, "S1", 2, "remove");
    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.readFile(filePath);
    const ws2 = wb2.getWorksheet("S1")!;
    const expected = "FFFFC7CE";
    for (let c = 1; c <= 4; c++) {
      const fill = ws2.getRow(2).getCell(c).fill;
      expect(fill && fill.type === "pattern" && "fgColor" in fill && fill.fgColor && "argb" in fill.fgColor).toBe(true);
      if (fill && fill.type === "pattern" && "fgColor" in fill) {
        const argb = (fill.fgColor as { argb?: string }).argb;
        expect(argb?.toUpperCase()).toBe(expected);
      }
    }
  });

  it("recognizes Decision as triage column header", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-"));
    const filePath = path.join(dir, "dec.xlsx");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("S1");
    ws.getRow(1).getCell(1).value = "User";
    ws.getRow(1).getCell(2).value = "Decision";
    ws.getRow(2).getCell(1).value = "u1";
    ws.getRow(2).getCell(2).value = "mute";
    await wb.xlsx.writeFile(filePath);

    const { rows } = await loadFollowerRows(filePath, "S1", 0);
    expect(rows[0].status).toBe("mute");
  });

  it("maps unknown TriageStatus cell text to prior", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-"));
    const filePath = path.join(dir, "p.xlsx");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("S1");
    ws.getRow(1).getCell(1).value = "User";
    ws.getRow(1).getCell(2).value = "TriageStatus";
    ws.getRow(2).getCell(1).value = "someone";
    ws.getRow(2).getCell(2).value = "manual note";
    await wb.xlsx.writeFile(filePath);

    const { rows } = await loadFollowerRows(filePath, "S1", 0);
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("prior");
  });

  it("syncAllRowFillsFromTriageStatus paints keep, pending white, and mute across row width", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-"));
    const filePath = path.join(dir, "sync.xlsx");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("S1");
    ws.getRow(1).getCell(1).value = "Username";
    ws.getRow(1).getCell(2).value = "Note";
    ws.getRow(1).getCell(3).value = "TriageStatus";
    ws.getRow(2).getCell(1).value = "@r2";
    ws.getRow(2).getCell(2).value = "x";
    ws.getRow(2).getCell(3).value = "keep";
    ws.getRow(3).getCell(1).value = "@r3";
    ws.getRow(3).getCell(2).value = "y";
    ws.getRow(3).getCell(3).value = "";
    ws.getRow(4).getCell(1).value = "@r4";
    ws.getRow(4).getCell(2).value = "z";
    ws.getRow(4).getCell(3).value = "mute";
    await wb.xlsx.writeFile(filePath);

    await syncAllRowFillsFromTriageStatus(filePath, "S1", 0);

    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.readFile(filePath);
    const ws2 = wb2.getWorksheet("S1")!;
    const lastCol = 3;
    const green = "FFC6EFCE";
    const white = "FFFFFFFF";
    const yellow = "FFFFEB9C";
    for (let c = 1; c <= lastCol; c++) {
      expect(patternArgb(ws2.getRow(2).getCell(c).fill)).toBe(green);
      expect(patternArgb(ws2.getRow(3).getCell(c).fill)).toBe(white);
      expect(patternArgb(ws2.getRow(4).getCell(c).fill)).toBe(yellow);
    }
  });

  it("sync strips Excel table and paints uniform remove/keep fills across columns", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-"));
    const filePath = path.join(dir, "table.xlsx");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("S1");
    ws.addTable({
      name: "Followers",
      ref: "A1",
      headerRow: true,
      totalsRow: false,
      style: {
        theme: "TableStyleMedium2",
        showFirstColumn: true,
        showColumnStripes: true
      },
      columns: [{ name: "Username" }, { name: "Note" }, { name: "TriageStatus" }],
      rows: [
        ["user1", "a", "remove"],
        ["user2", "b", "keep"]
      ]
    });
    await wb.xlsx.writeFile(filePath);

    await syncAllRowFillsFromTriageStatus(filePath, "S1", 0);

    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.readFile(filePath);
    const ws2 = wb2.getWorksheet("S1")!;
    expect(ws2.getTables().length).toBe(0);

    const red = "FFFFC7CE";
    const green = "FFC6EFCE";
    const lastCol = 3;
    for (let c = 1; c <= lastCol; c++) {
      expect(patternArgb(ws2.getRow(2).getCell(c).fill)).toBe(red);
      expect(patternArgb(ws2.getRow(3).getCell(c).fill)).toBe(green);
    }
  });

  it("sync produces uniform remove fill when row cells share one style object", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-"));
    const filePath = path.join(dir, "shared-style.xlsx");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("S1");
    ws.getRow(1).getCell(1).value = "Username";
    ws.getRow(1).getCell(2).value = "Note";
    ws.getRow(1).getCell(3).value = "TriageStatus";
    const sharedStyle: Partial<ExcelJS.Style> = {
      fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFC6EFCE" } }
    };
    const r2 = ws.getRow(2);
    r2.getCell(1).value = "@u";
    r2.getCell(2).value = "n";
    r2.getCell(3).value = "remove";
    for (let c = 1; c <= 3; c++) {
      r2.getCell(c).style = sharedStyle;
    }
    await wb.xlsx.writeFile(filePath);

    await syncAllRowFillsFromTriageStatus(filePath, "S1", 0);

    const wb2 = new ExcelJS.Workbook();
    await wb2.xlsx.readFile(filePath);
    const ws2 = wb2.getWorksheet("S1")!;
    const red = "FFFFC7CE";
    for (let c = 1; c <= 3; c++) {
      expect(patternArgb(ws2.getRow(2).getCell(c).fill)).toBe(red);
    }
  });
});
