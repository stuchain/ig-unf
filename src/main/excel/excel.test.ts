/** @vitest-environment node */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readDecisions } from "./readDecisions";
import { writeWorkbook } from "./writeWorkbook";

let dir: string;
beforeEach(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-")); });
afterEach(() => fs.rm(dir, { recursive: true, force: true }));

async function workbook(rows: unknown[][]): Promise<string> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet("S");
  rows.forEach((row) => sheet.addRow(row));
  const file = path.join(dir, "list.xlsx");
  await wb.xlsx.writeFile(file);
  return file;
}
const names = (content: { rows: { username: string }[] }) => content.rows.map((row) => row.username);

describe("readDecisions", () => {
  it("keeps the first account of a plain list without a header", async () => {
    const content = await readDecisions(await workbook([["first"], ["second"]]));
    expect(names(content)).toEqual(["first", "second"]);
    expect(content.warnings[0]).toContain("first");
  });
  it("prefers profile links over display names", async () => {
    const content = await readDecisions(await workbook([["Name", "Link"], ["Anna", "https://www.instagram.com/_u/anna_real"], ["Bo", "https://www.instagram.com/_u/bo_real"]]));
    expect([content.columns[content.column], names(content)]).toEqual(["Link", ["anna_real", "bo_real"]]);
  });
  it("reads the layout written by version 0.1", async () => {
    const content = await readDecisions(await workbook([
      ["Username", "Instagram URL", "Column 3", "TriageStatus", "Done"],
      ["a", "https://www.instagram.com/_u/a", "x", "unfollow", true], ["b", "https://www.instagram.com/_u/b", "x", "keep", false],
      ["c", "https://www.instagram.com/_u/c", "x", "ask Maria", ""], ["d", "https://www.instagram.com/_u/d", "x", "", ""]
    ]));
    expect(content.rows).toEqual([
      { username: "a", decision: "remove", done: true, note: undefined }, { username: "b", decision: "keep", done: false, note: undefined },
      { username: "c", decision: undefined, done: false, note: "ask Maria" }, { username: "d", decision: undefined, done: false, note: undefined }
    ]);
  });
  it("skips a title row and numbering, and lets you choose another column", async () => {
    const file = await workbook([["1", "ann"], ["2", "bob"]]);
    expect(names(await readDecisions(file))).toEqual(["ann", "bob"]);
    expect(names(await readDecisions(file, 0))).toEqual(["1", "2"]);
    expect(names(await readDecisions(await workbook([["My accounts"], ["ann"]])))).toEqual(["ann"]);
  });
  it.each(["x", "sheet"])("reads workbooks whose XML uses the %s prefix", async (prefix) => {
    const file = await workbook([["Username", "Action"], ["alpha", "mute"]]);
    const zip = await JSZip.loadAsync(await fs.readFile(file));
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
    await fs.writeFile(file, await zip.generateAsync({ type: "nodebuffer" }));
    expect((await readDecisions(file)).rows[0]).toMatchObject({ username: "alpha", decision: "mute" });
  });
});

it("reads back its own export", async () => {
  const file = path.join(dir, "out.xlsx");
  await writeWorkbook(file, [
    { username: "b", following: true, follower: false, pending: false, decision: "remove", done: true, followedAt: "2020-01-02T00:00:00.000Z" },
    { username: "a", following: true, follower: true, pending: false }, { username: "fan", following: false, follower: true, pending: false }
  ]);
  const content = await readDecisions(file);
  expect(names(content)).toEqual(["a", "b"]);
  expect(content.rows[1]).toMatchObject({ decision: "remove", done: true });
});

it("writes when to ask again, and does not read it back as a decision", async () => {
  const file = path.join(dir, "out.xlsx");
  await writeWorkbook(file, [{ username: "a", following: true, follower: false, pending: false, askAgainAt: new Date(2027, 0, 27).toISOString() }]);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const [headers, row] = [1, 2].map((n) => wb.worksheets[0].getRow(n).values as unknown[]);
  expect(row[headers.indexOf("Ask again on")]).toEqual(new Date("2027-01-27"));
  expect((await readDecisions(file)).rows).toEqual([{ username: "a", decision: undefined, done: false, note: undefined }]);
});

it("writes that you no longer follow someone you unfollowed", async () => {
  const file = path.join(dir, "out.xlsx");
  await writeWorkbook(file, [{ username: "gone", following: true, follower: true, pending: false, decision: "remove", removeFollower: true, done: true }, { username: "open", following: true, follower: true, pending: false, decision: "remove" }]);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const sheet = wb.worksheets[0];
  const column = (name: string) => (sheet.getRow(1).values as string[]).indexOf(name);
  expect([2, 3].map((row) => ["Username", "Done", "You follow", "Follows you"].map((name) => sheet.getRow(row).getCell(column(name)).value)))
    .toEqual([["gone", "Yes", "No", "No"], ["open", "No", "Yes", "Yes"]]);
});
