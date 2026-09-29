/** @vitest-environment node */
import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { applyDecisionToRow, loadFollowerRows, parseXlsxPreview, syncAllRowFillsFromTriageStatus } from "./xlsxService";

function patternArgb(fill: ExcelJS.Cell["fill"]): string | undefined {
  if (!fill || fill.type !== "pattern" || !("fgColor" in fill) || !fill.fgColor || !("argb" in fill.fgColor)) return undefined;
  return (fill.fgColor as { argb?: string }).argb?.toUpperCase();
}

describe("xlsxService integration", () => {
  it.each(["x", "sheet"])("reads %s-prefixed Excel XML and absolute table targets, then saves decisions", async (prefix) => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-prefix-"));
    try {
      const filePath = path.join(dir, "export.xlsx");
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Following");
      ws.addTable({
        name: "Following", ref: "A1", headerRow: true,
        columns: [{ name: "Username" }, { name: "Note" }, { name: "Action" }],
        rows: [["alpha", "literal <x:v> & café", ""], ["beta", "second", "mute"]]
      });
      const zip = await JSZip.loadAsync(await wb.xlsx.writeBuffer());
      const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
      for (const entry of Object.values(zip.files)) {
        if (entry.dir || !entry.name.endsWith(".xml")) continue;
        const document = new DOMParser().parseFromString(await entry.async("string"), "application/xml");
        for (const element of Array.from(document.getElementsByTagNameNS(ns, "*"))) {
          const replacement = document.createElementNS(ns, `${prefix}:${element.localName}`);
          for (const attr of Array.from(element.attributes)) replacement.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
          while (element.firstChild) replacement.appendChild(element.firstChild);
          element.parentNode!.replaceChild(replacement, element);
        }
        zip.file(entry.name, new XMLSerializer().serializeToString(document));
      }
      const relPath = "xl/worksheets/_rels/sheet1.xml.rels";
      zip.file(relPath, "\uFEFF" + (await zip.file(relPath)!.async("string")).replace('../tables/table1.xml', '/xl/tables/table1.xml'));
      await fs.writeFile(filePath, await zip.generateAsync({ type: "nodebuffer" }));
      const before = await fs.readFile(filePath);
      const preview = await parseXlsxPreview(filePath);
      expect(preview.headers).toEqual(["Username", "Note", "Action"]);
      const { rows } = await loadFollowerRows(filePath, preview.sheetName, 0);
      expect(rows.map((row) => row.status)).toEqual(["pending", "mute"]);
      expect(await fs.readFile(filePath)).toEqual(before);
      await applyDecisionToRow(filePath, preview.sheetName, rows[0].sheetRow, "keep");
      const saved = new ExcelJS.Workbook();
      await saved.xlsx.readFile(filePath);
      expect(saved.worksheets[0].getCell("B2").text).toBe("literal <x:v> & café");
      expect((await loadFollowerRows(filePath, preview.sheetName, 0)).rows.map((row) => row.status)).toEqual(["keep", "mute"]);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

  it("includes the first profile in headerless exports and keeps row mapping after saving", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-headerless-"));
    try {
      const filePath = path.join(dir, "export.xlsx");
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Following");
      ws.addRow(["alpha", "https://www.instagram.com/_u/alpha", new Date("2026-09-01T00:00:00Z")]);
      ws.addRow(["beta", "https://www.instagram.com/_u/beta", new Date("2026-09-02T00:00:00Z")]);
      await wb.xlsx.writeFile(filePath);
      const before = await fs.readFile(filePath);
      const preview = await parseXlsxPreview(filePath);
      expect(preview.headers).toEqual(["Username", "Instagram URL", "Column 3"]);
      expect(preview.warnings[0]).toContain("no header row");
      const initial = await loadFollowerRows(filePath, preview.sheetName, 0);
      expect(initial.rows.map((r) => [r.handle, r.sheetRow])).toEqual([["alpha", 2], ["beta", 3]]);
      expect(await fs.readFile(filePath)).toEqual(before);
      await syncAllRowFillsFromTriageStatus(filePath, preview.sheetName, 0);
      for (const row of initial.rows) await applyDecisionToRow(filePath, preview.sheetName, row.sheetRow, row.index === 0 ? "keep" : "remove");
      const reloaded = await loadFollowerRows(filePath, preview.sheetName, 0);
      expect(reloaded.rows.map((r) => [r.handle, r.sheetRow, r.status])).toEqual([["alpha", 2, "keep"], ["beta", 3, "remove"]]);
      expect((await parseXlsxPreview(filePath)).warnings).toEqual([]);
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });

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
