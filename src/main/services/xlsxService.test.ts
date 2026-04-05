/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { applyDecisionToRow, loadFollowerRows, parseXlsxPreview } from "./xlsxService";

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
});
