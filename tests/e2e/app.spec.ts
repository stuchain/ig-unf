import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { _electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { writeExportZip } from "../../src/test/exportFixture";

const ROOT = path.resolve(__dirname, "../..");
let dir: string;
let app: ElectronApplication;
let page: Page;
const suggestionsFile = () => path.join(dir, "home", "suggestions.json");

/** Set to an installed or packaged app to test that instead of the build in this folder. */
const PACKAGED_APP = process.env.IG_UNF_APP;

/** Opens the built app from another folder, with its own data and a stand-in for Instagram. Nothing reaches the network. */
async function open(): Promise<void> {
  app = await _electron.launch({
    cwd: os.tmpdir(),
    colorScheme: null, // otherwise Playwright pretends that the computer is always set to light
    executablePath: PACKAGED_APP,
    args: [...(PACKAGED_APP ? [] : [ROOT]), `--user-data-dir=${path.join(dir, "data")}`],
    env: { ...process.env as Record<string, string>, IG_UNF_DOWNLOADS: path.join(dir, "downloads"), IG_UNF_SUGGESTIONS: suggestionsFile() }
  });
  await app.evaluate(async ({ app: electronApp, session, shell }) => {
    // On a slow computer this can run before Electron is ready, and there is no session until then.
    await electronApp.whenReady();
    session.fromPartition("persist:ig-unf").protocol.handle("https", (request) => {
      const { pathname } = new URL(request.url);
      // Like Instagram, the message is added by a script after the page has loaded.
      const limited = Boolean((globalThis as { limited?: boolean }).limited);
      if (pathname === "/instagram/" && !limited) {
        return new Response("<title>Instagram</title><script>setTimeout(() => { document.title = 'Instagram (@instagram) • Instagram photos'; }, 400)</script>", { headers: { "content-type": "text/html; charset=utf-8" } });
      }
      const body = pathname.startsWith("/gone") || limited
        ? `<main></main><script>setTimeout(() => { document.querySelector("main").innerHTML = "<h2>Sorry, this page isn't available.</h2>"; }, 400)</script>`
        : `<h1>${pathname}</h1><p>My bio: sorry, this page isn't available. Joke!</p><input id="box">`;
      return new Response(`<meta charset="utf-8"><body>${body}</body>`, { headers: { "content-type": "text/html" } });
    });
    const opened: string[] = [];
    (globalThis as unknown as { opened: string[] }).opened = opened;
    shell.openExternal = async (url: string) => { opened.push(url); };
  });
  page = await app.firstWindow();
  await expect(page.getByRole("navigation")).toBeVisible();
}
const paneUrl = () => app.evaluate(({ webContents }) => webContents.getAllWebContents().find((c) => c.getType() === "webview")?.getURL());
const pressInPane = (key: string, focusBox = false) => app.evaluate(async ({ webContents }, [keyCode, box]) => {
  const pane = webContents.getAllWebContents().find((c) => c.getType() === "webview")!;
  pane.focus();
  await pane.executeJavaScript(box ? "document.getElementById('box').focus()" : "document.activeElement.blur()");
  pane.sendInputEvent({ type: "keyDown", keyCode: keyCode as string });
  pane.sendInputEvent({ type: "keyUp", keyCode: keyCode as string });
}, [key, focusBox] as const);
const heading = (name: string) => page.getByRole("heading", { name: new RegExp(`^${name}( Close friend)?$`) });
const importOffered = async () => {
  await page.getByRole("button", { name: "Import this" }).click();
  await page.getByRole("button", { name: "Import", exact: true }).click();
};

test.beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-app-"));
  await fs.mkdir(path.join(dir, "downloads"));
});
test.afterEach(async () => {
  await app?.close();
  await fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

test("from a downloaded export to finished unfollows", async () => {
  await writeExportZip(path.join(dir, "downloads", "instagram-me-2026-12-20-a.zip"),
    { following: ["ann", "bob", "cat", "dan"], followers: ["dan"], pending: ["eve"], closeFriends: ["cat"] }, new Date("2026-12-20T00:00:00Z"));
  await open();
  await importOffered();
  await page.getByRole("button", { name: "Review: Don't follow you back" }).click();

  // Profile opens, and shortcuts work with either side focused.
  await expect(heading("ann")).toBeVisible();
  await expect.poll(paneUrl).toBe("https://www.instagram.com/ann/");
  await page.keyboard.press("s");
  await expect(heading("bob")).toBeVisible();
  await expect.poll(paneUrl).toBe("https://www.instagram.com/bob/");
  await pressInPane("r", true);
  await page.waitForTimeout(500);
  await expect(heading("bob")).toBeVisible();
  await pressInPane("r");
  await expect(heading("cat")).toBeVisible();

  // A close friend needs a second press, and undo brings the account back.
  const paneBox = () => page.locator("webview").boundingBox();
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  const before = await paneBox();
  await page.getByRole("button", { name: /^Unfollow/ }).click();
  await expect(page.getByRole("alert")).toContainText("close friend");
  await expect(heading("cat")).toBeVisible();
  expect(await paneBox()).toEqual(before); // Instagram stays put when a message shows
  await page.keyboard.press("k");
  await expect(heading("ann")).toBeVisible(); // the skipped account returns
  await page.keyboard.press("Control+z");
  await expect(heading("cat")).toBeVisible();
  await page.keyboard.press("k");

  // Reopening continues where you left off.
  await app.close();
  await open();
  await page.getByRole("button", { name: /^Continue: Don't follow you back, 1 left/ }).click();
  await expect(heading("ann")).toBeVisible();
  await expect.poll(paneUrl).toBe("https://www.instagram.com/ann/");
  await page.keyboard.press("2");
  await page.getByRole("button", { name: "Go through the 2 to do on Instagram" }).click();
  await expect(heading("ann")).toBeVisible();
  await page.keyboard.press("d");
  await expect(heading("bob")).toBeVisible();

  // The next export ticks off an unfollow that was carried out but not marked.
  await page.getByRole("button", { name: "Lists", exact: true }).click();
  await writeExportZip(path.join(dir, "downloads", "instagram-me-2026-12-23-b.zip"), { following: ["cat", "dan"], followers: ["dan", "new"], pending: [] });
  await importOffered();
  await expect(page.getByRole("status")).toContainText("1 finished unfollow was ticked off");
  await expect(page.getByRole("button", { name: "To do on Instagram (0)" })).toBeVisible();
});

test("keeps moving past profiles that are gone, however many come in a row", async () => {
  const gone = Array.from({ length: 8 }, (_, n) => `gone${n + 1}`);
  await writeExportZip(path.join(dir, "downloads", "instagram-me-2026-12-20-a.zip"), { following: [...gone, "here"], followers: ["dan"], pending: [] });
  await open();
  await importOffered();
  await page.getByRole("button", { name: "Review: Don't follow you back" }).click();
  await expect(page.getByText("Checking that Instagram still shows other profiles")).toBeVisible();
  await expect(heading("here")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "Show list" }).click();
  await expect(page.getByText("Not available", { exact: true })).toHaveCount(gone.length);
  // The windows used for checking are closed again.
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(1);
});

test("stops moving past profiles when Instagram shows none at all", async () => {
  await writeExportZip(path.join(dir, "downloads", "instagram-me-2026-12-20-a.zip"),
    { following: ["__deleted__abc", "gone1", "here", "gone2", "gone3", "gone4"], followers: ["dan"], pending: [] });
  await open();
  await importOffered();
  const limit = (limited: boolean) => app.evaluate((_electron, value) => { (globalThis as { limited?: boolean }).limited = value; }, limited);
  await limit(true);
  await page.getByRole("button", { name: "Review: Don't follow you back" }).click();
  // Three are moved past; at the fourth in a row, Instagram's own profile isn't shown either.
  await expect(page.getByRole("alert")).toContainText("may be limiting you");
  await expect(heading("gone4")).toBeVisible();
  await limit(false);
  await page.keyboard.press("x");
  await expect(heading("here")).toBeVisible();
  // The same words in someone's bio don't count.
  await page.waitForTimeout(1500);
  await expect(heading("here")).toBeVisible();
  // Undo brings a profile back without marking it again straight away.
  await page.keyboard.press("Control+z");
  await expect(heading("gone4")).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(heading("gone4")).toBeVisible();

  await page.getByRole("button", { name: "Lists", exact: true }).click();
  await page.getByRole("button", { name: "Review: Profile not available" }).click();
  await expect(heading("__deleted__abc")).toBeVisible();
  await expect(page.getByText("Instagram lists this account as deleted.")).toBeVisible();
});

test("putting people off and new exports work together, and both are still there after a restart", async () => {
  const add = (day: string, following: string[], followers: string[]) => writeExportZip(path.join(dir, "downloads", `instagram-me-2026-${day}-a.zip`),
    { following, followers, pending: [] }, new Date(`2026-${day}T12:00:00Z`));
  await add("10-10", ["ann", "bob", "cat"], ["dan"]);
  await open();
  await importOffered();
  await page.getByRole("button", { name: "Review: Don't follow you back" }).click();
  for (const name of ["ann", "bob", "cat"]) {
    await expect(heading(name)).toBeVisible();
    await page.keyboard.press("l");
    await expect(page.getByRole("button", { name: "30 days" })).toBeVisible();
    // Going to another screen and back in the middle of choosing leaves nothing behind.
    if (name === "ann") {
      await page.getByRole("button", { name: "History", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Your history" })).toBeVisible();
      await page.keyboard.press("3");
      await page.getByRole("button", { name: "Lists", exact: true }).click();
      await page.getByRole("button", { name: "Review: Don't follow you back" }).click();
      await expect(heading("ann")).toBeVisible();
      await expect(page.getByRole("button", { name: "30 days" })).toHaveCount(0);
      await page.keyboard.press("l");
      await expect(page.getByRole("button", { name: "30 days" })).toBeVisible();
    }
    await page.keyboard.press("3");
  }
  await expect(page.getByText("Everyone in this list is handled")).toBeVisible();
  await page.getByRole("button", { name: "Back to lists" }).click();

  // Ann follows back, you stopped following Cat, and Bob is still waiting.
  await add("11-10", ["ann", "bob"], ["ann", "dan"]);
  await importOffered();
  await expect(page.getByText("Your lists are up to date.")).toBeVisible();
  const check = async () => {
    await expect(page.getByRole("button", { name: "Review: Don't follow you back" })).toHaveAccessibleDescription(/1 for later/);
    await page.getByRole("button", { name: "History", exact: true }).click();
    await page.getByText("1 joined, 0 left").click();
    await expect(page.getByText("New followers (1)")).toBeVisible();
    await expect(page.getByText("You no longer follow (1)")).toBeVisible();
    await expect(page.getByText("@cat")).toBeVisible();
  };
  await check();
  await app.close();
  const file = path.join(dir, "data", "library.json");
  const library = JSON.parse(await fs.readFile(file, "utf8"));
  expect([library.accounts.ann.askAgainAt, library.accounts.cat, typeof library.accounts.bob.askAgainAt]).toEqual([undefined, undefined, "string"]);
  await open();
  await check();
});

test("shows how your lists changed over your exports, and who came and went", async () => {
  const add = (day: string, followers: string[]) => writeExportZip(path.join(dir, "downloads", `instagram-me-2026-${day}-a.zip`),
    { following: ["ann", "bob"], followers, pending: [] }, new Date(`2026-${day}T12:00:00Z`));
  await add("10-10", ["bob", "cat"]);
  await open();
  const tab = page.getByRole("button", { name: "History", exact: true });
  await expect(tab).toBeDisabled();
  await importOffered();
  await tab.click();
  await expect(page.getByText("This is your first export.")).toBeVisible();
  await add("11-10", ["bob", "dan", "eve"]);
  await importOffered();
  await expect(page.getByRole("status")).toContainText("Your lists are up to date");
  await add("12-10", ["bob", "dan", "eve"]);
  await importOffered();
  await tab.click();

  await expect(page.getByRole("img", { name: /^Followers: 2 on .*, 3 on / })).toBeVisible();
  await expect(page.getByRole("img", { name: /^You follow: 2 on .*, 2 on / })).toBeVisible();
  await expect(page.getByText(/^1 more since/)).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: /followers, \d+ following/ })).toHaveText([/Nothing changed/, /2 joined, 1 left/, /Start of your history/]);
  await page.getByText("2 joined, 1 left").click();
  await expect(page.getByText("New followers (2)")).toBeVisible();
  await expect(page.getByText("@cat")).toBeVisible();
  // Pointing at the chart shows the numbers of that export in both charts.
  await page.mouse.move(0, 0);
  const box = (await page.getByRole("img", { name: /^Followers/ }).boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + 80);
  await expect(page.getByRole("figure").filter({ hasText: "Followers" })).toContainText(/^Followers2/);
});

test("shows problems on the first screen", async () => {
  await open();
  const bad = path.join(dir, "bad.zip");
  await fs.writeFile(bad, "not a zip");
  await app.evaluate(({ dialog }, file) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] }); }, bad);
  await page.getByRole("button", { name: "Choose the zip file" }).click();
  await expect(page.getByRole("alert")).toContainText("could not be opened as a zip");
});

test("exports to Excel and keeps the pane on Instagram", async () => {
  await writeExportZip(path.join(dir, "downloads", "instagram-me-2026-12-20-a.zip"), { following: ["ann"], followers: ["dan"], pending: [] });
  await open();
  await importOffered();
  const out = path.join(dir, "out.xlsx");
  await app.evaluate(({ dialog }, filePath) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath }); }, out);
  await page.getByRole("button", { name: "Export to Excel" }).click();
  await expect(page.getByRole("status")).toContainText("Saved to");
  expect((await fs.stat(out)).size).toBeGreaterThan(1000);

  await page.getByRole("button", { name: "Get my list from Instagram" }).click();
  await expect.poll(paneUrl).toContain("accountscenter.instagram.com");
  await app.evaluate(async ({ webContents }) => {
    const pane = webContents.getAllWebContents().find((c) => c.getType() === "webview")!;
    await pane.executeJavaScript("setTimeout(() => { location.href = 'https://example.com/elsewhere'; }, 0)");
  });
  await expect.poll(() => app.evaluate(() => (globalThis as unknown as { opened: string[] }).opened)).toEqual(["https://example.com/elsewhere"]);
  expect(await paneUrl()).toContain("accountscenter.instagram.com");
});

test("Claude suggests, and nothing is decided until it is approved", async () => {
  test.skip(Boolean(PACKAGED_APP), "A packaged app always uses the real suggestions file");
  await writeExportZip(path.join(dir, "downloads", "instagram-me-2026-12-20-a.zip"),
    { following: ["ann", "bob", "cat", "dan"], followers: ["dan"], closeFriends: ["bob"] }, new Date("2026-12-20T00:00:00Z"));
  await open();
  await importOffered();

  // Talk to the packed server the way Claude does, away from this folder so it can't borrow its libraries.
  const server = path.join(dir, "server.js");
  await fs.copyFile(path.join(ROOT, "dist-mcp", "server.js"), server);
  const claude = new Client({ name: "test", version: "1" });
  await claude.connect(new StdioClientTransport({ command: "node", args: [server], cwd: dir, env: { IG_UNF_DATA: path.join(dir, "data"), IG_UNF_SUGGESTIONS: suggestionsFile() } }));
  const ask = async (name: string, args: Record<string, unknown> = {}) => JSON.parse(((await claude.callTool({ name, arguments: args })).content[0] as { text: string }).text);
  try {
    expect((await claude.listTools()).tools.map((tool) => tool.name)).toEqual(["get_overview", "list_accounts", "suggest_decisions"]);
    expect(await ask("get_overview")).toMatchObject({ following: 4, followers: 1, suggestionsWaiting: 0 });
    const read = await ask("list_accounts", { list: "notFollowingBack", limit: 2 });
    expect(read).toMatchObject({ total: 3, accounts: [{ username: "ann" }, { username: "bob", closeFriend: true }] });
    expect(await ask("suggest_decisions", { suggestions: [
      { username: "@Ann", decision: "remove", reason: "Looks like a shop" }, { username: "bob", decision: "remove", reason: "Old follow" },
      { username: "cat", decision: "keep", reason: "Sounds like a friend" }, { username: "stranger", decision: "remove", reason: "x" }
    ] })).toMatchObject({ saved: 3, refused: [{ username: "stranger" }], waitingInApp: 3 });
  } finally {
    await claude.close();
  }

  await expect(page.getByText("Suggested by Claude: 3 accounts")).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Review suggestions" }).click();
  await expect(heading("ann")).toBeVisible();
  await expect(page.getByText("Looks like a shop")).toBeVisible();
  await expect(page.getByText("0 of 3 handled")).toBeVisible();
  await page.keyboard.press("a");
  // A close friend still needs a second press, and your own choice wins over the suggestion.
  await expect(heading("bob")).toBeVisible();
  await page.getByRole("button", { name: /Approve/ }).click();
  await expect(page.getByRole("alert")).toContainText("close friend");
  await page.keyboard.press("k");
  await expect(heading("cat")).toBeVisible();
  await page.keyboard.press("a");
  await expect(page.getByText("Everyone in this list is handled")).toBeVisible();
  const library = JSON.parse(await fs.readFile(path.join(dir, "data", "library.json"), "utf8"));
  expect(["ann", "bob", "cat"].map((name) => library.accounts[name].decision)).toEqual(["remove", "keep", "keep"]);
});

test("unfollows someone and removes them as a follower", async () => {
  await writeExportZip(path.join(dir, "downloads", "instagram-me-2026-12-20-a.zip"), { following: ["ann", "bob"], followers: ["ann", "bob"] }, new Date("2026-12-20T00:00:00Z"));
  await open();
  await importOffered();
  await page.getByRole("button", { name: "Review: Mutual" }).click();
  await expect(heading("ann")).toBeVisible();
  // Shortcuts wait while a window is open, whichever side has the focus. Escape closes it.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send("ig-unf:update", { currentVersion: "1.0.0", version: "2.0.0", status: "ready" }));
  await page.getByRole("button", { name: "Version 2.0.0 is ready" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("k");
  await pressInPane("k");
  await page.waitForTimeout(500);
  await expect(page.getByText("0 of 2 handled")).toBeAttached();
  await page.getByRole("dialog").getByRole("button", { name: "Later" }).focus();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Version 2.0.0 is ready" })).toBeFocused();
  await page.keyboard.press("f");
  await expect(heading("bob")).toBeVisible();
  await page.keyboard.press("r");
  await page.getByRole("button", { name: "Go through the 2 to do on Instagram" }).click();

  await expect(heading("ann")).toBeVisible();
  await page.getByRole("button", { name: "Copy name and open my followers" }).click();
  await expect.poll(paneUrl).toBe("https://www.instagram.com/me/followers/");
  expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe("ann");
  await page.getByRole("button", { name: "Back to their profile" }).click();
  await expect.poll(paneUrl).toBe("https://www.instagram.com/ann/");
  await page.keyboard.press("d");

  // It can still be added while going through the to-do list, and the next account opens on its own profile.
  await expect(heading("bob")).toBeVisible();
  await expect.poll(paneUrl).toBe("https://www.instagram.com/bob/");
  await page.getByRole("button", { name: /Remove as follower too/ }).click();
  await expect(page.getByRole("button", { name: "Copy name and open my followers" })).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
});

test("picks again without the people you unfollowed", async () => {
  await writeExportZip(path.join(dir, "downloads", "instagram-me-2026-12-20-a.zip"),
    { following: ["ann", "bob", "cat", "dan"], followers: ["dan"], pending: [] }, new Date("2026-12-20T00:00:00Z"));
  await open();
  await importOffered();
  const list = page.getByRole("button", { name: "Review: Don't follow you back" });
  await list.click();
  for (const [name, key] of [["ann", "r"], ["bob", "k"], ["cat", "k"]]) {
    await expect(heading(name)).toBeVisible();
    await page.keyboard.press(key);
  }
  await page.getByRole("button", { name: "Go through the 1 to do on Instagram" }).click();
  await expect(heading("ann")).toBeVisible();
  await page.keyboard.press("d");
  await expect(page.getByText("Nothing left to do on Instagram")).toBeVisible();
  if (process.env.SHOT) { await page.waitForTimeout(1500); await page.screenshot({ path: `${process.env.SHOT}-finished.png` }); }

  // The numbers count the unfollow straight away.
  await page.getByRole("button", { name: "Back to lists" }).click();
  await expect(page.getByRole("heading", { name: "You follow 3 people" })).toBeVisible();
  await expect(list).toHaveAccessibleDescription(/All decided 2$/);
  if (process.env.SHOT) { await page.waitForTimeout(1500); await page.screenshot({ path: `${process.env.SHOT}-lists.png` }); }

  // Only the two you kept come by again, and Undo puts the whole round back.
  await page.getByRole("button", { name: "Pick again: Don't follow you back" }).click();
  await expect(heading("bob")).toBeVisible();
  await expect(page.getByText("0 of 2 handled")).toBeAttached();
  await page.keyboard.press("Control+z");
  await expect(page.getByText("Everyone in this list is handled")).toBeVisible();
  await page.getByRole("button", { name: "Pick again", exact: true }).click();
  await expect(heading("bob")).toBeVisible();
  await page.keyboard.press("r");
  await expect(heading("cat")).toBeVisible();

  // After a restart the round goes on where it was, still without ann.
  await app.close();
  await open();
  await page.getByRole("button", { name: /^Continue: Don't follow you back, 1 left/ }).click();
  await expect(heading("cat")).toBeVisible();
  await page.getByRole("button", { name: "Show list" }).click();
  await expect(page.getByRole("complementary").getByRole("listitem")).toHaveText([/bob/, /cat/]);
});

test("asks again later about people who still don't follow you", async () => {
  await writeExportZip(path.join(dir, "downloads", "instagram-me-2026-12-20-a.zip"),
    { following: ["ann", "bob", "cat", "dan"], followers: ["dan"], pending: [] }, new Date("2026-12-20T00:00:00Z"));
  await open();
  await importOffered();
  await page.getByRole("button", { name: "Review: Don't follow you back" }).click();
  await expect(heading("ann")).toBeVisible();
  await expect(page.locator("webview.settle")).toBeVisible();

  // The choice of days takes the place of the buttons, and Instagram stays where it is.
  const paneBox = () => page.locator("webview").boundingBox();
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  const before = await paneBox();
  await page.keyboard.press("l");
  await expect(page.getByRole("button", { name: "30 days" })).toBeVisible();
  expect(await paneBox()).toEqual(before);
  // Also in a small window, where the buttons need two rows.
  await page.keyboard.press("Escape");
  const small = (width: number) => app.evaluate(({ BrowserWindow }, value) => BrowserWindow.getAllWindows()[0].setSize(value, 800), width);
  await small(1000);
  await page.getByRole("button", { name: "Show list" }).click();
  await page.waitForTimeout(800);
  const beforeSmall = await paneBox();
  await page.keyboard.press("l");
  await expect(page.getByRole("button", { name: "30 days" })).toBeVisible();
  await page.waitForTimeout(300);
  expect(await paneBox()).toEqual(beforeSmall);
  await page.getByRole("button", { name: "Hide list" }).click();
  await small(1480);
  await page.keyboard.press("k"); // means nothing here, so it must not decide
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^Keep/ })).toBeVisible();
  await expect(heading("ann")).toBeVisible();

  // With the keyboard, also from Instagram, and with the mouse.
  await pressInPane("l");
  await expect(page.getByRole("button", { name: "90 days" })).toBeVisible();
  await pressInPane("9");
  await expect(heading("bob")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Keep/ })).toBeVisible();
  await page.getByRole("button", { name: /^Ask later/ }).click();
  await page.getByRole("button", { name: "30 days" }).click();
  await expect(heading("cat")).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(heading("bob")).toBeVisible();
  await expect(page.getByText("You'll be asked again")).toHaveCount(0);
  await page.keyboard.press("l");
  await page.keyboard.press("3");
  await expect(heading("cat")).toBeVisible();
  await page.keyboard.press("k");
  await expect(page.getByText("Everyone in this list is handled")).toBeVisible();
  await page.getByRole("button", { name: "Back to lists" }).click();
  await expect(page.getByRole("button", { name: "Review: Don't follow you back" })).toHaveAccessibleDescription(/2 for later/);
  await expect(page.getByRole("button", { name: "Review them" })).toHaveCount(0);

  // When the day has come, only the people whose turn it is are back.
  await app.close();
  const file = path.join(dir, "data", "library.json");
  const library = JSON.parse(await fs.readFile(file, "utf8"));
  library.accounts.bob.askAgainAt = "2026-12-25T00:00:00.000Z";
  await fs.writeFile(file, JSON.stringify(library));
  await open();
  await expect(page.getByRole("heading", { name: "Time to decide about 1 person" })).toBeVisible();
  await page.getByRole("button", { name: "Review them" }).click();
  await expect(heading("bob")).toBeVisible();
  await expect(page.getByText(/You put this off until/)).toBeVisible();
  await page.keyboard.press("r");
  await expect(page.getByText("Everyone in this list is handled")).toBeVisible();

  // Someone who follows you back by the next import doesn't come back.
  await page.getByRole("button", { name: "Back to lists" }).click();
  await writeExportZip(path.join(dir, "downloads", "instagram-me-2026-12-23-b.zip"), { following: ["ann", "bob", "cat", "dan"], followers: ["ann", "dan"], pending: [] });
  await importOffered();
  await expect(page.getByText("Your lists are up to date.")).toBeVisible();
  expect(JSON.parse(await fs.readFile(file, "utf8")).accounts.ann.askAgainAt).toBeUndefined();

  // Nobody here can be put off, so the button isn't there.
  await page.getByRole("button", { name: "Review: Mutual" }).click();
  await expect(page.getByRole("button", { name: /^Keep/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Ask later/ })).toHaveCount(0);
});

test("shows a new version with its notes, and Later leaves it waiting", async () => {
  await open();
  const send = (state: object) => app.evaluate(({ BrowserWindow }, value) => BrowserWindow.getAllWindows()[0].webContents.send("ig-unf:update", value), { currentVersion: "1.0.0", version: "2.0.0", ...state });
  await expect(page.getByText(/^ig-unf \d+\.\d+\.\d+/)).toBeVisible();
  await send({ status: "downloading", progress: 40 });
  await expect(page.getByText("Downloading version 2.0.0… 40%")).toBeVisible();
  await send({ status: "ready", notes: "- Something **better**" });
  await page.getByRole("button", { name: "Version 2.0.0 is ready" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Something better")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Restart now" })).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await dialog.getByRole("button", { name: "Later" }).click();
  await expect(page.getByRole("button", { name: "Version 2.0.0 is ready" })).toBeVisible();
});

test("uses the dark or light colours you choose, also after a restart", async () => {
  await open();
  const ground = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.getByLabel("Appearance").selectOption("dark");
  await expect.poll(ground).toBe("rgb(17, 17, 18)");
  await app.close();
  await open();
  await expect.poll(ground).toBe("rgb(17, 17, 18)");
  await page.getByLabel("Appearance").selectOption("light");
  await expect.poll(ground).toBe("rgb(255, 255, 255)");
});

test("never shows a page from before under the next name", async () => {
  const names = Array.from({ length: 12 }, (_, i) => `person${i + 10}`);
  await writeExportZip(path.join(dir, "downloads", "instagram-me-2026-12-20-a.zip"), { following: names, followers: [] }, new Date("2026-12-20T00:00:00Z"));
  await open();
  await app.evaluate(({ session }) => {
    const { protocol } = session.fromPartition("persist:ig-unf");
    protocol.unhandle("https");
    let asked = 0;
    protocol.handle("https", async () => {
      await new Promise((resolve) => { setTimeout(resolve, [30, 120, 60, 200][asked++ % 4]); });
      // The start of the page comes first and the rest later, like on a real connection. In between it is not ready.
      const encoder = new TextEncoder();
      const body = new ReadableStream<Uint8Array>({
        async start(page) {
          page.enqueue(encoder.encode(`<title>Instagram</title>${" ".repeat(2000)}`));
          await new Promise((resolve) => { setTimeout(resolve, 150); });
          page.enqueue(encoder.encode("<p>The rest</p>"));
          page.close();
        }
      });
      return new Response(body, { headers: { "content-type": "text/html" } });
    });
  });
  await importOffered();
  await page.getByRole("button", { name: "Review: Don't follow you back" }).click();
  await expect(page.locator("webview.settle")).toBeVisible();
  // Looks at every frame: a page that is shown has to belong to the name above it.
  await page.evaluate(() => {
    const seen = window as unknown as { wrong: string[] };
    seen.wrong = [];
    const look = () => {
      const pane = document.querySelector<HTMLElement & { getURL(): string }>("webview.settle");
      const name = document.querySelector("h1")?.textContent;
      if (pane && !pane.getURL().endsWith(`/${name}/`)) seen.wrong.push(`${name}: ${pane.getURL()}`);
      requestAnimationFrame(look);
    };
    look();
  });
  for (const [i, key] of ["k", "r", "k", "Control+z", "k", "m", "Control+z", "Control+z", "s", "k", "r", "k", "Control+z", "m"].entries()) {
    await page.keyboard.press(key);
    await page.waitForTimeout([40, 140, 90, 250, 20][i % 5]);
  }
  // Undo while the next page has started to come in, but is not ready.
  for (const wait of [60, 120, 180, 240]) {
    await expect(page.locator("webview.settle")).toBeVisible();
    await page.keyboard.press("k");
    await page.waitForTimeout(wait);
    await page.keyboard.press("Control+z");
  }
  await expect(page.locator("webview.settle")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0, { timeout: 10_000 });
  expect(await page.evaluate(() => (window as unknown as { wrong: string[] }).wrong)).toEqual([]);
});

test("moves as much as you choose, also after a restart", async () => {
  await writeExportZip(path.join(dir, "downloads", "instagram-me-2026-12-20-a.zip"), { following: ["ann", "bob", "cat", "dan"], followers: ["dan"] }, new Date("2026-12-20T00:00:00Z"));
  await open();
  await importOffered();
  // Counts the pictures of profiles that fly into a button.
  const watch = () => page.evaluate(() => {
    const seen = window as unknown as { flights?: number };
    const watching = seen.flights !== undefined;
    seen.flights = 0;
    if (watching) return;
    new MutationObserver((changes) => { for (const { addedNodes } of changes) for (const node of addedNodes) if (node instanceof HTMLCanvasElement) seen.flights!++; }).observe(document.body, { childList: true });
  });
  const flights = () => page.evaluate(() => (window as unknown as { flights: number }).flights);
  const canDraw = await page.evaluate(() => Boolean(document.createElement("canvas").getContext("webgl")));
  const slider = () => page.getByRole("slider", { name: "Animations" });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(slider()).toHaveAttribute("aria-valuetext", "Medium");
  await slider().press("ArrowRight");
  await expect(slider()).toHaveAttribute("aria-valuetext", "A lot");
  await watch();

  await page.getByRole("button", { name: "Review: Don't follow you back" }).click();
  await expect(heading("ann")).toBeVisible();
  const loaded = () => expect(page.locator("webview.settle")).toBeVisible();
  await loaded();
  // For a moment after a page comes in there is nothing to take a picture of.
  // A computer without graphics, or one too slow to take the picture in time, simply shows the next person.
  const pictureMs = () => page.evaluate(async () => {
    const { igUnf } = window as unknown as { igUnf: { call(method: string, args: unknown[]): Promise<{ value?: Uint8Array | null }> } };
    const start = performance.now();
    const { value } = await igUnf.call("takePicture", []);
    return value ? performance.now() - start : null;
  });
  if (canDraw) await expect.poll(pictureMs).not.toBeNull();
  const quickly = canDraw && (await pictureMs() ?? Infinity) < 100;
  await page.keyboard.press("r");
  await expect(heading("bob")).toBeVisible();
  if (quickly) await expect.poll(flights).toBe(1);
  await expect(page.locator("canvas")).toHaveCount(0);
  await loaded();
  await page.keyboard.press("Control+z");
  await expect(heading("ann")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator("webview")).toHaveCSS("clip-path", "none");
  // Nothing gets lost when you decide faster than it moves, and then the profiles only fade.
  await loaded();
  await watch();
  const start = Date.now();
  for (const name of ["bob", "cat"]) { await page.keyboard.press("k"); await expect(heading(name)).toBeVisible(); }
  await loaded();
  await page.keyboard.press("m");
  await expect(page.getByText("Everyone in this list is handled")).toBeVisible();
  // Only the first of the three can have been slow enough to fly.
  if (Date.now() - start < 1900) expect(await flights()).toBeLessThanOrEqual(1);
  await expect(page.locator("canvas")).toHaveCount(0);

  // Undo brings the last person back too, although the buttons were gone.
  await page.keyboard.press("Control+z");
  await expect(heading("cat")).toBeVisible();
  await loaded();
  await expect(page.locator("canvas")).toHaveCount(0, { timeout: 10_000 });
  await expect(page.locator("webview")).toHaveCSS("clip-path", "none");
  await expect(page.locator("webview")).toHaveCSS("opacity", "1");
  await page.keyboard.press("m");
  await expect(page.getByText("Everyone in this list is handled")).toBeVisible();

  await page.getByRole("button", { name: "Back to lists" }).click();
  await slider().press("Home");
  await app.close();
  await open();
  await expect(slider()).toHaveAttribute("aria-valuetext", "Little");
  await watch();
  await page.getByRole("button", { name: "Review: Everyone you follow" }).click();
  await expect(heading("dan")).toBeVisible();
  await loaded();
  await page.keyboard.press("k");
  await expect(page.getByText("Everyone in this list is handled")).toBeVisible();
  expect(await flights()).toBe(0);
});
