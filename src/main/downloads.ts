import fs from "node:fs/promises";
import path from "node:path";
import type { DownloadOffer } from "../shared/types";
import { hasFollowLists } from "./export/readExport";

const EXPORT_NAME = /^instagram-.*\.zip$/i;

/** Finds the newest Instagram export in the Downloads folder that you have not imported or dismissed. */
export class DownloadFinder {
  private readonly sizes = new Map<string, number>();
  private readonly checked = new Map<string, boolean>();

  constructor(private readonly folder: string) {}

  async find(ignored: (fileName: string) => boolean): Promise<DownloadOffer | null> {
    const names = await fs.readdir(this.folder).catch(() => [] as string[]);
    const files: { full: string; name: string; modified: Date; size: number }[] = [];
    for (const name of names) {
      if (!EXPORT_NAME.test(name) || ignored(name)) continue;
      const full = path.join(this.folder, name);
      const stat = await fs.stat(full).catch(() => null);
      if (stat?.isFile()) files.push({ full, name, modified: stat.mtime, size: stat.size });
    }
    files.sort((a, b) => b.modified.getTime() - a.modified.getTime());
    for (const file of files) {
      const previous = this.sizes.get(file.full);
      this.sizes.set(file.full, file.size);
      // A download that is still growing is looked at again next time.
      if (previous !== undefined && previous !== file.size) return null;
      const key = `${file.full}|${file.size}|${file.modified.getTime()}`;
      let valid = this.checked.get(key);
      if (valid === undefined) {
        valid = await hasFollowLists(file.full);
        this.checked.set(key, valid);
      }
      if (valid) return { path: file.full, fileName: file.name, modifiedAt: file.modified.toISOString() };
    }
    return null;
  }
}
