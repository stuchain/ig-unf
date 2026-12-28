/** @vitest-environment node */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { writeExportZip } from "../test/exportFixture";
import { AppService, type Platform } from "./appService";
import { browserCommand } from "./browser";
import { dispatch } from "./dispatch";

let dir: string;
let platform: Platform;
let service: AppService;
const data = () => path.join(dir, "data");
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-"));
  platform = {
    suggestionsFile: path.join(dir, "home", "suggestions.json"), claudeServerFile: path.join(dir, "server.js"), version: "1.2.3", updater: { getState: () => ({ status: "off", currentVersion: "1.2.3" }), check: vi.fn(), restart: vi.fn(), releasePage: "" }, openFile: vi.fn(async () => undefined),
    dataFolder: data(), downloadsFolder: dir, pickFile: vi.fn(), pickSavePath: vi.fn(), openDefaultBrowser: vi.fn(async () => undefined), checkInstagram: vi.fn(async () => "shown" as const), setTheme: vi.fn(), takePicture: vi.fn(async () => null) };
  service = await AppService.start(platform);
});
afterEach(() => fs.rm(dir, { recursive: true, force: true }));

async function importLists(following: string[], followers: string[], name = "instagram-me-2026-12-23-a.zip") {
  const preview = await service.previewExport(await writeExportZip(path.join(dir, name), { following, followers, pending: [] }));
  return service.confirmImport(preview.id);
}
const find = async (username: string, from = service) => (await from.getState()).accounts.find((a) => a.username === username);

describe("appearance", () => {
  it("follows the computer until you choose, and remembers the choice", async () => {
    expect(platform.setTheme).toHaveBeenLastCalledWith("system");
    expect((await service.updateSettings({ theme: "dark" })).theme).toBe("dark");
    expect(platform.setTheme).toHaveBeenLastCalledWith("dark");
    await service.updateSettings({ theme: "pink" as never });
    vi.mocked(platform.setTheme).mockClear();
    await AppService.start(platform);
    expect(platform.setTheme).toHaveBeenLastCalledWith("dark");
  });
});

describe("animations", () => {
  it("remembers how much the app moves, and only accepts the three amounts", async () => {
    expect((await service.updateSettings({ motion: "lots" })).motion).toBe("lots");
    expect((await service.updateSettings({ motion: "wild" as never })).motion).toBe("lots");
    expect((await (await AppService.start(platform)).getState()).settings.motion).toBe("lots");
  });
});

describe("Claude", () => {
  it("shows only valid suggestions for undecided accounts, and changes nothing by itself", async () => {
    await importLists(["a", "b"], []);
    await service.decide("b", "keep");
    await fs.mkdir(path.dirname(platform.suggestionsFile));
    await fs.writeFile(platform.suggestionsFile, JSON.stringify([
      { username: "a", decision: "remove", reason: "x" }, { username: "b", decision: "remove", reason: "x" },
      { username: "stranger", decision: "remove", reason: "x" }, { username: "__proto__", decision: "keep" }, { username: "a", decision: "delete" }, null
    ]));
    expect(await service.getSuggestions()).toEqual([{ username: "a", decision: "remove", reason: "x" }]);
    expect((await find("a"))?.decision).toBeUndefined();
    await service.clearSuggestions();
    expect(await service.getSuggestions()).toEqual([]);
    await fs.writeFile(platform.suggestionsFile, "{broken");
    expect(await service.getSuggestions()).toEqual([]);
  });
  it("creates an extension that points at this person's data, and opens it", async () => {
    await fs.writeFile(platform.claudeServerFile, "server");
    const file = await service.connectClaude();
    expect(platform.openFile).toHaveBeenCalledWith(file);
    const zip = await JSZip.loadAsync(await fs.readFile(file));
    expect(await zip.file("server.js")!.async("string")).toBe("server");
    const manifest = JSON.parse(await zip.file("manifest.json")!.async("string"));
    expect(manifest).toMatchObject({ manifest_version: "0.3", version: "1.2.3" });
    expect(manifest.server.mcp_config.env).toEqual({ IG_UNF_DATA: data(), IG_UNF_SUGGESTIONS: platform.suggestionsFile, IG_UNF_VERSION: "1.2.3" });
  });
});

describe("AppService", () => {
  it("changes nothing until an import is confirmed, then stops offering that download", async () => {
    const preview = await service.previewExport(await writeExportZip(path.join(dir, "instagram-me-2026-12-23-a.zip"), { following: ["a", "b"], followers: ["b"] }));
    expect(preview.counts).toEqual({ following: 2, followers: 1, pending: 0, notFollowingBack: 1 });
    expect((await service.getState()).accounts).toEqual([]);
    expect(await service.getDownloadOffer()).not.toBeNull();
    await service.confirmImport(preview.id);
    expect((await service.getState()).accounts).toHaveLength(2);
    expect(await service.getDownloadOffer()).toBeNull();
    await expect(service.confirmImport(preview.id)).rejects.toThrow(/again/);
  });
  it("tells when a change is still being saved, so the app can wait before it closes", async () => {
    await importLists(["a"], []);
    expect(service.isSaving).toBe(false);
    void service.decide("a", "keep");
    expect(service.isSaving).toBe(true);
    await service.whenSaved();
    expect(service.isSaving).toBe(false);
    expect((await find("a", await AppService.start(platform)))?.decision).toBe("keep");
  });
  it("remembers decisions after a restart and undoes several steps", async () => {
    await importLists(["a", "b"], []);
    await service.decide("a", "remove");
    await service.setDone("a", true);
    expect(await find("a", await AppService.start(platform))).toMatchObject({ decision: "remove", done: true });
    expect((await service.undo()).undoLabel).toBe("Unfollow @a");
    await service.undo();
    expect((await find("a", await AppService.start(platform)))?.decision).toBeUndefined();
    await expect(service.undo()).rejects.toThrow(/nothing to undo/);
  });
  it("remembers unavailable profiles across imports, and can undo and clear that", async () => {
    await importLists(["a"], []);
    expect((await service.setUnavailable("a", true)).undoLabel).toBe("Not available @a");
    await service.undo();
    expect((await find("a"))?.unavailableSince).toBeUndefined();
    await service.setUnavailable("a", true);
    await importLists(["a"], [], "instagram-me-2026-12-24-b.zip");
    expect((await find("a"))?.unavailableSince).toBeDefined();
    await service.setUnavailable("a", false);
    expect((await find("a", await AppService.start(platform)))?.unavailableSince).toBeUndefined();
  });
  it("starts a new round for one list, remembers it, and can undo it in one step", async () => {
    await importLists(["a", "b", "gone", "friend"], ["friend"]);
    for (const name of ["a", "b", "friend"]) await service.decide(name, "keep");
    await service.decide("gone", "remove");
    await service.setDone("gone", true);
    const state = await service.pickAgain("notFollowingBack");
    expect(state.undoLabel).toBe("Pick again");
    const decisions = async (from = service) => Object.fromEntries((await from.getState()).accounts.map((a) => [a.username, a.decision]));
    expect(await decisions(await AppService.start(platform))).toEqual({ a: undefined, b: undefined, gone: "remove", friend: "keep" });
    expect((await service.undo()).accounts.map((a) => a.username).sort()).toEqual(["a", "b"]);
    expect(await decisions()).toEqual({ a: "keep", b: "keep", gone: "remove", friend: "keep" });
    await expect(service.pickAgain("everything" as never)).rejects.toThrow(/Unknown list/);
  });
  it("puts someone off for 30 or 90 days, remembers it, and can undo it", async () => {
    await importLists(["a", "b"], ["b"]);
    expect((await service.askLater("a", 30)).undoLabel).toBe("Later @a");
    expect((await find("a", await AppService.start(platform)))?.askAgainAt).toBeDefined();
    await service.undo();
    expect((await find("a"))?.askAgainAt).toBeUndefined();
    await expect(service.askLater("a", 7 as never)).rejects.toThrow(/30 or 90/);
    await expect(service.askLater("b", 30)).rejects.toThrow(/already follow you/);
  });
  it("treats putting someone off as a choice that an Excel file doesn't overrule", async () => {
    const file = path.join(dir, "old.xlsx");
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("S").addRows([["Username", "Decision"], ["a", "remove"], ["b", "keep"]]);
    await wb.xlsx.writeFile(file);
    await importLists(["a", "b"], []);
    await service.askLater("a", 90);
    vi.mocked(platform.pickFile).mockResolvedValue(file);
    const preview = (await service.pickWorkbook())!;
    expect(preview).toMatchObject({ decisions: 2, alreadyDecided: 1 });
    await service.applyWorkbook(preview.id);
    expect((await find("a"))?.decision).toBeUndefined();
    expect((await find("b"))?.decision).toBe("keep");
  });
  it("keeps every decision when they arrive at the same time", async () => {
    const names = Array.from({ length: 20 }, (_, i) => `u${i}`);
    await importLists(names, []);
    await Promise.all(names.map((name) => service.decide(name, "keep")));
    expect((await (await AppService.start(platform)).getState()).accounts.every((a) => a.decision === "keep")).toBe(true);
  });
  it("does not show a decision that could not be saved", async () => {
    await importLists(["a"], []);
    const rename = vi.spyOn(fs, "rename").mockRejectedValueOnce(new Error("disk full"));
    await expect(service.decide("a", "keep")).rejects.toThrow("disk full");
    rename.mockRestore();
    expect((await find("a"))?.decision).toBeUndefined();
    await service.decide("a", "mute");
    expect((await find("a"))?.decision).toBe("mute");
  });
  it("falls back to a backup when the library is damaged, and keeps the damaged file", async () => {
    await importLists(["a"], []);
    await service.decide("a", "keep");
    await importLists(["a"], [], "instagram-me-2026-12-24-b.zip");
    await fs.writeFile(path.join(data(), "library.json"), "{ broken");
    expect((await find("a", await AppService.start(platform)))?.decision).toBe("keep");
    expect((await fs.readdir(data())).some((name) => name.startsWith("library.damaged-"))).toBe(true);
  });
  it("brings in Excel decisions from the previous version without touching the file or newer decisions", async () => {
    const file = path.join(dir, "old.xlsx");
    const wb = new ExcelJS.Workbook();
    wb.addWorksheet("S").addRows([["Username", "TriageStatus", "Done"], ["a", "remove", true], ["b", "keep", false], ["later", "mute", false]]);
    await wb.xlsx.writeFile(file);
    const before = await fs.readFile(file);
    await importLists(["a", "b"], []);
    await fs.writeFile(path.join(data(), "last-session.json"), JSON.stringify({ xlsxPath: file }));
    expect((await service.getState()).earlierWorkbook).toBe(file);
    await service.decide("b", "mute");
    const picked = platform.pickFile as ReturnType<typeof vi.fn>;
    picked.mockResolvedValue(file);
    const preview = (await service.pickWorkbook())!;
    expect(preview).toMatchObject({ accounts: 3, decisions: 3, alreadyDecided: 1 });
    await service.applyWorkbook(preview.id);
    expect(await find("a")).toMatchObject({ decision: "remove", done: true });
    expect((await find("b"))?.decision).toBe("mute");
    await importLists(["a", "b", "later"], [], "instagram-me-2026-12-24-b.zip");
    expect(await find("later")).toMatchObject({ decision: "mute", following: true });
    expect(await fs.readFile(file)).toEqual(before);
  });
  it("only answers known requests, with readable errors", async () => {
    for (const name of ["constructor", "commit", "store", "toString", 5]) expect(await dispatch(service, name, [])).toEqual({ ok: false, message: "Unknown request." });
    expect(await dispatch(service, "decide", ["nobody", "keep"])).toMatchObject({ ok: false, message: expect.stringContaining("no longer in your lists") });
    expect(await dispatch(service, "getState", [])).toMatchObject({ ok: true });
  });
});

describe("browserCommand", () => {
  it("passes the address as one argument, without a shell", () => {
    expect(browserCommand("chrome", "https://x/$(id)", "darwin")).toEqual({ command: "/usr/bin/open", args: ["-a", "Google Chrome", "https://x/$(id)"] });
  });
  it("finds browsers installed for one Windows user, or reports none", () => {
    const env = { ProgramFiles: "C:\\Program Files", LOCALAPPDATA: "C:\\Users\\me\\AppData\\Local" };
    expect(browserCommand("chrome", "u", "win32", env, (file) => file.startsWith("C:\\Users"))?.command).toBe("C:\\Users\\me\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe");
    expect(browserCommand("chrome", "u", "win32", env, () => false)).toBeNull();
  });
});
