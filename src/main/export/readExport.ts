import path from "node:path";
import type { ExportData, ExportEntry } from "../../shared/types";
import { parseHtmlEntries, parseJsonEntries } from "./parseEntries";
import { withExportFiles, type ExportFile } from "./source";

/** Large accounts get followers_1, followers_2 and so on. */
const FILES = {
  following: /(^|\/)following(_\d+)?\.(html|json)$/i,
  followers: /(^|\/)followers(_\d+)?\.(html|json)$/i,
  pending: /(^|\/)pending_follow_requests(_\d+)?\.(html|json)$/i,
  closeFriends: /(^|\/)close_friends(_\d+)?\.(html|json)$/i,
  favorites: /(^|\/)profiles_you.{0,8}ve_favorited(_\d+)?\.(html|json)$/i
};
const isWanted = (name: string) => Object.values(FILES).some((pattern) => pattern.test(name));

async function readList(files: ExportFile[], pattern: RegExp): Promise<ExportEntry[] | undefined> {
  const matching = files.filter((file) => pattern.test(file.name));
  if (!matching.length) return undefined;
  const found = new Map<string, ExportEntry>();
  for (const file of matching) {
    const content = await file.read();
    let entries: ExportEntry[];
    try {
      entries = file.name.toLowerCase().endsWith(".json") ? parseJsonEntries(content) : parseHtmlEntries(content);
    } catch {
      throw new Error(`${path.posix.basename(file.name)} in this export is damaged. Try downloading the export again.`);
    }
    for (const entry of entries) if (!found.has(entry.username)) found.set(entry.username, entry);
  }
  return [...found.values()];
}

/** "instagram-some.name-2026-12-23-bHzJo9rT.zip" → "some.name" */
export function exportOwner(fileName: string): string | undefined {
  return /^instagram-(.+)-\d{4}-\d{2}-\d{2}-/i.exec(fileName)?.[1].toLowerCase();
}

export async function readExport(sourcePath: string): Promise<ExportData> {
  return withExportFiles(sourcePath, isWanted, async (files) => {
    const following = await readList(files, FILES.following);
    const followers = await readList(files, FILES.followers);
    if (!following || !followers) {
      const missing = !following && !followers ? "following and followers lists" : !following ? "following list" : "followers list";
      throw new Error(`This file does not contain your ${missing}. On Instagram, export “Followers and following” and try again.`);
    }
    if (!following.length) throw new Error("No accounts could be read from the following list in this export.");
    const fileName = path.basename(sourcePath);
    return {
      fileName,
      owner: exportOwner(fileName),
      exportedAt: new Date(Math.max(...files.map((file) => file.modifiedAt.getTime()))).toISOString(),
      following,
      followers,
      pending: await readList(files, FILES.pending),
      closeFriends: await readList(files, FILES.closeFriends),
      favorites: await readList(files, FILES.favorites)
    };
  });
}

/** Quick check used on downloads: lists the zip without unpacking it. */
export async function hasFollowLists(sourcePath: string): Promise<boolean> {
  try {
    return await withExportFiles(sourcePath, (name) => FILES.following.test(name) || FILES.followers.test(name), async (files) =>
      files.some((file) => FILES.following.test(file.name)) && files.some((file) => FILES.followers.test(file.name)));
  } catch {
    return false;
  }
}
