import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseUsername } from "../../shared/instagram";
import type { Suggestion } from "../../shared/types";

const MAX_REASON = 300;

/**
 * Where Claude leaves its suggestions. Deliberately in the home folder and not in the app's data folder:
 * Claude for Windows runs in a package whose writes to AppData go to a private copy that the app can't see.
 */
export function defaultSuggestionsFile(): string {
  return path.join(os.homedir(), ".ig-unf", "suggestions.json");
}

/** Another program writes this file, so anything that isn't a proper suggestion is ignored. */
export async function readSuggestions(file: string): Promise<Suggestion[]> {
  let entries: unknown;
  try {
    entries = JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    return [];
  }
  if (!Array.isArray(entries)) return [];
  return entries.flatMap((entry: Partial<Suggestion> | null) => {
    const username = typeof entry?.username === "string" ? parseUsername(entry.username) : null;
    if (!entry || !username || !["keep", "remove", "mute"].includes(entry.decision as string)) return [];
    return [{ username, decision: entry.decision!, reason: String(entry.reason ?? "").slice(0, MAX_REASON) }];
  });
}

export async function writeSuggestions(file: string, suggestions: Suggestion[]): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(suggestions), "utf8");
  await fs.rename(temporary, file);
}
