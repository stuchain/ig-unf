/** @vitest-environment node */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Client, InMemoryTransport } from "@modelcontextprotocol/client";
import { expect, it } from "vitest";
import { applyExport, askLater, decide, emptyLibrary, markDone } from "../shared/library";
import { localDay } from "../shared/lists";
import { createServer } from "./tools";

it("tells Claude who was put off, and refuses suggestions about them until then", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ig-unf-"));
  const library = applyExport(emptyLibrary(), { fileName: "e.zip", following: [{ username: "ann" }, { username: "bob" }], followers: [] });
  library.accounts.ann = askLater(library.accounts.ann, 30);
  const day = localDay(library.accounts.ann.askAgainAt!);
  const [ours, theirs] = InMemoryTransport.createLinkedPair();
  const claude = new Client({ name: "test", version: "1" });
  await Promise.all([createServer({ readLibrary: async () => library, suggestionsFile: path.join(dir, "s.json") }, "1").connect(theirs), claude.connect(ours)]);
  const ask = async (name: string, args: Record<string, unknown> = {}) => JSON.parse(((await claude.callTool({ name, arguments: args })).content[0] as { text: string }).text);
  try {
    expect((await ask("get_overview")).lists[0]).toMatchObject({ total: 2, undecided: 1 });
    expect(await ask("list_accounts", { list: "notFollowingBack" })).toMatchObject({ total: 1, accounts: [{ username: "bob" }] });
    expect(await ask("list_accounts", { list: "notFollowingBack", show: "later" })).toMatchObject({ total: 1, accounts: [{ username: "ann", putOffUntil: day }] });
    expect(await ask("suggest_decisions", { suggestions: [{ username: "ann", decision: "remove", reason: "x" }] }))
      .toMatchObject({ saved: 0, refused: [{ username: "ann", why: expect.stringContaining(day) }] });
  } finally {
    await claude.close();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

it("doesn't tell Claude that you still follow someone you unfollowed", async () => {
  const library = applyExport(emptyLibrary(), { fileName: "e.zip", following: [{ username: "ann" }, { username: "bob" }], followers: [] });
  library.accounts.ann = markDone(decide(library.accounts.ann, "remove"), true);
  const [ours, theirs] = InMemoryTransport.createLinkedPair();
  const claude = new Client({ name: "test", version: "1" });
  await Promise.all([createServer({ readLibrary: async () => library, suggestionsFile: path.join(os.tmpdir(), "ig-unf-none.json") }, "1").connect(theirs), claude.connect(ours)]);
  const ask = async (name: string, args: Record<string, unknown> = {}) => JSON.parse(((await claude.callTool({ name, arguments: args })).content[0] as { text: string }).text);
  try {
    expect(await ask("get_overview")).toMatchObject({ following: 1 });
    expect(await ask("list_accounts", { list: "following", show: "all" })).toMatchObject({ total: 1, accounts: [{ username: "bob" }] });
  } finally {
    await claude.close();
  }
});
