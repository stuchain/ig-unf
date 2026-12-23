import fs from "node:fs/promises";
import path from "node:path";
import yauzl from "yauzl";

/** Far above any real follower list; protects against damaged or hostile archives. */
const MAX_FILE_BYTES = 200 * 1024 * 1024;

export interface ExportFile {
  name: string;
  modifiedAt: Date;
  read(): Promise<string>;
}

/** Opens a zip or an unzipped folder, passes the files whose path matches, and closes it again. */
export async function withExportFiles<T>(sourcePath: string, matches: (name: string) => boolean, use: (files: ExportFile[]) => Promise<T>): Promise<T> {
  if ((await fs.stat(sourcePath)).isDirectory()) return use(await filesInFolder(sourcePath, matches));
  let zip: yauzl.ZipFile;
  try {
    zip = await yauzl.openPromise(sourcePath, { autoClose: false });
  } catch {
    throw new Error("This file could not be opened as a zip. If it is still downloading, wait for it to finish and try again.");
  }
  try {
    const files: ExportFile[] = [];
    for await (const entry of zip.eachEntry()) {
      if (matches(entry.fileName)) {
        files.push({ name: entry.fileName, modifiedAt: entry.getLastModDate(), read: () => readEntry(zip, entry) });
      }
    }
    return await use(files);
  } finally {
    zip.close();
  }
}

async function readEntry(zip: yauzl.ZipFile, entry: yauzl.Entry): Promise<string> {
  if (entry.uncompressedSize > MAX_FILE_BYTES) throw new Error(`${path.posix.basename(entry.fileName)} is too large to be a follow list.`);
  const chunks: Buffer[] = [];
  // yauzl stops with an error if an entry unpacks to more than its declared size.
  for await (const chunk of await zip.openReadStreamPromise(entry)) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}

async function filesInFolder(root: string, matches: (name: string) => boolean): Promise<ExportFile[]> {
  const files: ExportFile[] = [];
  const visit = async (folder: string, depth: number): Promise<void> => {
    for (const entry of await fs.readdir(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory() && depth < 4) await visit(full, depth + 1);
      if (!entry.isFile()) continue;
      const name = path.relative(path.dirname(root), full).split(path.sep).join("/");
      if (!matches(name)) continue;
      const stat = await fs.stat(full);
      if (stat.size > MAX_FILE_BYTES) throw new Error(`${entry.name} is too large to be a follow list.`);
      files.push({ name, modifiedAt: stat.mtime, read: () => fs.readFile(full, "utf8") });
    }
  };
  await visit(root, 0);
  return files;
}
