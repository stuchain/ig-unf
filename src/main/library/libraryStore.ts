import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { emptyLibrary } from "../../shared/library";
import type { Library } from "../../shared/types";

const KEPT_BACKUPS = 10;

/** Keeps the library in one JSON file. Every save is written completely before it replaces the old file. */
export class LibraryStore {
  private readonly file: string;
  private readonly backups: string;

  constructor(folder: string) {
    this.file = path.join(folder, "library.json");
    this.backups = path.join(folder, "backups");
  }

  async load(): Promise<Library> {
    let text: string;
    try {
      text = await fs.readFile(this.file, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptyLibrary();
      throw error;
    }
    try {
      return parseLibrary(text);
    } catch {
      // Keep the damaged file for inspection and fall back to the newest backup that opens.
      await fs.rename(this.file, path.join(path.dirname(this.file), `library.damaged-${Date.now()}.json`));
      for (const name of (await this.backupNames()).reverse()) {
        try { return parseLibrary(await fs.readFile(path.join(this.backups, name), "utf8")); }
        catch { /* try the one before it */ }
      }
      return emptyLibrary();
    }
  }

  /** Callers save one at a time (see AppService.commit). */
  async save(library: Library): Promise<void> {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const temporary = `${this.file}.${randomUUID()}.tmp`;
    try {
      await fs.writeFile(temporary, JSON.stringify(library), "utf8");
      await replaceFile(temporary, this.file);
    } finally {
      await fs.rm(temporary, { force: true });
    }
  }

  /** Copies the current file aside. Called before every import. */
  async backup(): Promise<void> {
    await fs.mkdir(this.backups, { recursive: true });
    try {
      await fs.copyFile(this.file, path.join(this.backups, `library-${new Date().toISOString().replace(/[:.]/g, "-")}.json`));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
      throw error;
    }
    const names = await this.backupNames();
    for (const name of names.slice(0, -KEPT_BACKUPS)) await fs.rm(path.join(this.backups, name), { force: true });
  }

  private async backupNames(): Promise<string[]> {
    const names = await fs.readdir(this.backups).catch(() => [] as string[]);
    return names.filter((name) => /^library-.*\.json$/.test(name)).sort();
  }
}

/** Reads the library without repairing or changing anything. */
export async function readLibraryFile(file: string): Promise<Library> {
  try {
    return parseLibrary(await fs.readFile(file, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return emptyLibrary();
    throw error;
  }
}

function parseLibrary(text: string): Library {
  const value = JSON.parse(text) as Library;
  if (value?.version !== 1 || typeof value.accounts !== "object" || !Array.isArray(value.imports)) throw new Error("Not a library file.");
  const empty = emptyLibrary();
  return { ...empty, ...value, settings: { ...empty.settings, ...value.settings } };
}

/** Windows briefly refuses to replace a file while a virus scanner is reading it. */
async function replaceFile(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try { return await fs.rename(from, to); }
    catch (error) {
      if (attempt === 5 || !["EPERM", "EBUSY", "EACCES"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error;
      await new Promise((resolve) => setTimeout(resolve, 50 * attempt));
    }
  }
}
