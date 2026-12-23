/** @vitest-environment node */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { followersHtml, followingHtml, writeExportZip } from "../../test/exportFixture";
import { DownloadFinder } from "../downloads";
import { parseExportDate, parseJsonEntries } from "./parseEntries";
import { exportOwner, readExport } from "./readExport";

let dir: string;
beforeEach(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-")); });
afterEach(() => fs.rm(dir, { recursive: true, force: true }));
const names = (entries?: { username: string }[]) => entries?.map((e) => e.username);

describe("readExport", () => {
  it("reads both HTML layouts, and dates", async () => {
    const zip = await writeExportZip(path.join(dir, "instagram-some.me-2026-12-23-abc.zip"), {
      following: ["Alpha", "beta.b"], followers: ["alpha"], pending: ["waiting"], closeFriends: ["alpha"], favorites: ["beta.b"]
    });
    const data = await readExport(zip);
    expect(data.owner).toBe("some.me");
    expect(data.following).toEqual([{ username: "alpha", date: "2024-12-19T08:05:00.000Z" }, { username: "beta.b", date: "2024-12-19T08:05:00.000Z" }]);
    expect(data.followers).toEqual([{ username: "alpha", date: "2019-01-02T23:15:00.000Z" }]);
    // The table's link is a website, not the person.
    expect(data.pending).toEqual([{ username: "waiting", date: "2025-03-05T00:30:00.000Z" }]);
    expect([names(data.closeFriends), names(data.favorites)]).toEqual([["alpha"], ["beta.b"]]);
  });
  it("joins followers split over several files, and reads an unzipped folder", async () => {
    const folder = path.join(dir, "export", "connections", "followers_and_following");
    await fs.mkdir(folder, { recursive: true });
    await fs.writeFile(path.join(folder, "following.html"), followingHtml(["a"]));
    await fs.writeFile(path.join(folder, "followers_1.html"), followersHtml(["b", "c"]));
    await fs.writeFile(path.join(folder, "followers_2.html"), followersHtml(["c", "d"]));
    const data = await readExport(path.join(dir, "export"));
    expect(names(data.followers)?.sort()).toEqual(["b", "c", "d"]);
    expect(data.pending).toBeUndefined();
  });
  it("reads the JSON format", () => {
    const item = (value: string | undefined, title = "") => ({ title, string_list_data: [{ href: `https://www.instagram.com/${value ?? title}`, value, timestamp: 1546300800 }] });
    expect(parseJsonEntries(JSON.stringify([item("one")]))).toEqual([{ username: "one", date: "2019-01-01T00:00:00.000Z" }]);
    expect(parseJsonEntries(JSON.stringify({ relationships_following: [item(undefined, "two")] }))[0].username).toBe("two");
    expect(parseJsonEntries(JSON.stringify([{ timestamp: 1546300800, label_values: [{ label: "Name", value: "X" }, { label: "Username", value: "three" }] }]))[0].username).toBe("three");
  });
  it("explains what is wrong with a file", async () => {
    const bad = path.join(dir, "bad.zip");
    await fs.writeFile(bad, "not a zip");
    await expect(readExport(bad)).rejects.toThrow(/could not be opened as a zip/);
    const other = new JSZip();
    other.file("photos/x.txt", "x");
    await fs.writeFile(bad, await other.generateAsync({ type: "nodebuffer" }));
    await expect(readExport(bad)).rejects.toThrow(/does not contain your following and followers lists/);
  });
});

it("reads export dates and owners", () => {
  expect(parseExportDate("Dec 19, 2026 12:05 pm")).toBe("2026-12-19T12:05:00.000Z");
  expect(parseExportDate("19 Δεκ 2026")).toBeUndefined();
  expect(exportOwner("instagram-a.b_c-2026-12-23-bHz (1).zip")).toBe("a.b_c");
});

it("offers the newest finished export in Downloads", async () => {
  const finder = new DownloadFinder(dir);
  expect(await finder.find(() => false)).toBeNull();
  await fs.writeFile(path.join(dir, "instagram-photos.zip"), "not an export");
  const zip = await writeExportZip(path.join(dir, "instagram-me-2026-12-23-a.zip"), { following: ["a"], followers: ["b"] });
  expect((await finder.find(() => false))?.path).toBe(zip);
  expect(await finder.find((name) => name.includes("me-2026"))).toBeNull();
  await fs.appendFile(zip, "more");
  expect(await finder.find(() => false)).toBeNull();
});
