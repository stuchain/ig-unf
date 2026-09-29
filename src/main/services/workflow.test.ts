/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import { loadFollowerRows, previewWorkbook } from "./xlsxService";
import { readWorkbook } from "./workbookReader";
import type { SessionPayload, WorkbookSelection } from "../../shared/types";

const mocked = vi.hoisted(() => ({ handlers: new Map<string, (...args: any[]) => Promise<any>>(), navigate: vi.fn(), saveSession: vi.fn() }));
vi.mock("electron", () => ({
  app: { whenReady: () => new Promise(() => {}), on: vi.fn() }, BrowserWindow: vi.fn(),
  dialog: {}, ipcMain: { handle: (name: string, fn: (...args: any[]) => Promise<any>) => mocked.handlers.set(name, fn) }
}));
vi.mock("./browserController", () => ({ BrowserController: class { navigate = mocked.navigate; close = vi.fn(); } }));
vi.mock("./sessionService", () => ({ saveSession: mocked.saveSession, clearSession: vi.fn(), appendHistory: vi.fn(), exportHistory: vi.fn(), loadSession: vi.fn() }));
import "../../../electron/main";

const call = (name: string, ...args: any[]) => mocked.handlers.get(name)!(null, ...args);
let directory: string;
async function workbook(name: string, rows: unknown[][]): Promise<WorkbookSelection> {
  const filePath = path.join(directory, name);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Following");
  ws.addRow(["Username", "Instagram URL", "Action", "Done"]);
  for (const row of rows) ws.addRow(row);
  await wb.xlsx.writeFile(filePath);
  return { xlsxPath: filePath, sheetName: ws.name, usernameColIndex: 0 };
}
const user = (name: string, action = "", done = false) => [name, `https://www.instagram.com/${name}/`, action, done];
const start = async (s: WorkbookSelection) => {
  await call("session:create", s.xlsxPath, s.sheetName, s.usernameColIndex, "embedded");
  return call("runner:run") as Promise<SessionPayload>;
};

beforeEach(async () => {
  await call("runner:stop");
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-workflow-"));
  mocked.navigate.mockReset();
});
afterEach(async () => {
  await call("runner:stop");
  await fs.rm(directory, { recursive: true, force: true });
});

describe("workbook workflow through Electron IPC", () => {
  it("previews without writing, backs up before editing, saves separate completion, and undoes", async () => {
    const selected = await workbook("current.xlsx", [user("alpha"), user("beta", "keep", true)]);
    const original = await fs.readFile(selected.xlsxPath);
    const preview = await call("workbook:preview", selected);
    expect(preview.rows).toHaveLength(2);
    expect(preview.rows[1]).toMatchObject({ status: "keep", done: true });
    await start(selected);
    expect(await fs.readFile(selected.xlsxPath)).toEqual(original);
    let payload = await call("runner:decision", "remove");
    expect(payload.session.rows[0]).toMatchObject({ status: "remove", done: false });
    expect(await fs.readFile(payload.session.backupPath)).toEqual(original);
    const decided = await fs.readFile(selected.xlsxPath);
    payload = await call("runner:done", 0, true);
    expect(payload.session.rows[0].done).toBe(true);
    expect((await loadFollowerRows(selected.xlsxPath, selected.sheetName, 0)).rows[0].done).toBe(true);
    await call("runner:undo");
    expect(await fs.readFile(selected.xlsxPath)).toEqual(decided);
    await call("runner:select", 0);
    payload = await call("runner:decision", "mute");
    expect(payload.session.rows[0].status).toBe("mute");
    payload = await call("runner:undo");
    expect(payload.session.rows[0]).toMatchObject({ status: "remove", done: false });
    expect(await fs.readFile(selected.xlsxPath)).toEqual(decided);
    expect(payload.undoLabel).toBeUndefined();
    expect(await fs.readdir(path.join(directory, "ig-unf-backups"))).toHaveLength(1);
  });

  it("undoes the first decision byte-for-byte and restores the current account", async () => {
    const selected = await workbook("current.xlsx", [user("alpha"), user("beta")]);
    const original = await fs.readFile(selected.xlsxPath);
    await start(selected);
    await call("runner:decision", "keep");
    const restored = await call("runner:undo");
    expect(restored.session.currentIndex).toBe(0);
    expect(restored.session.rows[0].status).toBe("in_progress");
    expect(await fs.readFile(selected.xlsxPath)).toEqual(original);
  });

  it("revisits decided accounts without erasing their decision or completed flag", async () => {
    const selected = await workbook("current.xlsx", [user("alpha", "mute", true), user("beta")]);
    await start(selected);
    let payload = await call("runner:select", 0);
    expect(payload.session.rows[0]).toMatchObject({ status: "mute", done: true });
    payload = await call("runner:decision", "mute");
    expect(payload.session.rows[0].done).toBe(true);
    await call("runner:select", 0);
    payload = await call("runner:decision", "remove");
    expect(payload.session.rows[0].done).toBe(false);
    await expect(call("runner:done", 1, true)).rejects.toThrow("Choose a decision");
  });

  it("blocks writes and undo if the workbook was externally edited", async () => {
    const selected = await workbook("current.xlsx", [user("alpha"), user("beta")]);
    await start(selected);
    await call("runner:decision", "keep");
    const wb = await readWorkbook(selected.xlsxPath);
    wb.worksheets[0].getCell("F2").value = "An outside edit must survive";
    await wb.xlsx.writeFile(selected.xlsxPath);
    const external = await fs.readFile(selected.xlsxPath);
    await expect(call("runner:undo")).rejects.toThrow("changed outside");
    await expect(call("runner:decision", "mute")).rejects.toThrow("changed outside");
    expect(await fs.readFile(selected.xlsxPath)).toEqual(external);
  });

  it("compares reordered exports, preserves conflicts, skips duplicates and carries notes", async () => {
    const previous = await workbook("previous.xlsx", [user("alpha", "remove", true), user("beta", "keep"), user("gone", "mute"), user("dupe", "keep"), user("dupe", "mute"), user("note", "check later")]);
    const current = await workbook("current.xlsx", [user("new"), user("beta", "mute"), user("alpha"), user("dupe"), user("note")]);
    const original = await fs.readFile(current.xlsxPath);
    const source = await fs.readFile(previous.xlsxPath);
    const result = await call("workbook:compare", previous, current);
    expect(result).toMatchObject({ sharedCount: 4, carryCount: 2, conflictCount: 1, duplicateCount: 1 });
    expect(result.added.map((r: { handle: string }) => r.handle)).toEqual(["new"]);
    expect(result.absent.map((r: { handle: string }) => r.handle)).toEqual(["gone"]);
    expect(await fs.readFile(current.xlsxPath)).toEqual(original);
    const carried = await call("workbook:carry");
    expect(carried.rows.map((r: { decisionText: string }) => r.decisionText)).toEqual(["", "mute", "remove", "", "check later"]);
    expect(carried.rows[2].done).toBe(false);
    expect(await fs.readFile(carried.backupPath)).toEqual(original);
    expect(await fs.readFile(previous.xlsxPath)).toEqual(source);
  });

  it("requires a fresh comparison when either export changes", async () => {
    const previous = await workbook("previous.xlsx", [user("alpha", "keep")]);
    const current = await workbook("current.xlsx", [user("alpha")]);
    await call("workbook:compare", previous, current);
    const original = await fs.readFile(current.xlsxPath);
    await fs.appendFile(previous.xlsxPath, " ");
    await expect(call("workbook:carry")).rejects.toThrow("changed outside");
    expect(await fs.readFile(current.xlsxPath)).toEqual(original);
  });

  it("backs up headerless exports before adding headers and undo restores their layout", async () => {
    const filePath = path.join(directory, "headerless.xlsx");
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Following");
    ws.addRow(["alpha", "https://www.instagram.com/_u/alpha"]);
    ws.addRow(["beta", "https://www.instagram.com/_u/beta"]);
    await wb.xlsx.writeFile(filePath);
    const original = await fs.readFile(filePath);
    const preview = await previewWorkbook(filePath);
    await start({ xlsxPath: filePath, sheetName: preview.sheetName, usernameColIndex: 0 });
    const payload = await call("runner:decision", "keep");
    expect(await fs.readFile(payload.session.backupPath)).toEqual(original);
    expect((await previewWorkbook(filePath)).rows).toHaveLength(2);
    await call("runner:undo");
    expect(await fs.readFile(filePath)).toEqual(original);
  });
});
