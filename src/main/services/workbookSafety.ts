import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type ExcelJS from "exceljs";

const backups = new Map<string, string>();

export async function ensureWorkbookBackup(filePath: string): Promise<string> {
  const resolved = await fs.realpath(filePath);
  const existing = backups.get(resolved);
  if (existing) {
    await fs.access(existing);
    return existing;
  }
  const directory = path.join(path.dirname(resolved), "ig-unf-backups");
  await fs.mkdir(directory, { recursive: true });
  const name = path.parse(resolved);
  const backupPath = path.join(directory, `${name.name}.${new Date().toISOString().replace(/[:.]/g, "-")}.${randomUUID().slice(0, 8)}${name.ext}`);
  await fs.copyFile(resolved, backupPath, fs.constants.COPYFILE_EXCL);
  backups.set(resolved, backupPath);
  return backupPath;
}

/** Write alongside the source, then replace it only after serialization succeeds. */
export async function replaceWorkbookBytes(filePath: string, bytes: Uint8Array): Promise<void> {
  const temporaryPath = `${filePath}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporaryPath, bytes, { flag: "wx" });
    await fs.rename(temporaryPath, filePath);
  } finally {
    await fs.unlink(temporaryPath).catch(() => undefined);
  }
}

export async function saveWorkbook(wb: ExcelJS.Workbook, filePath: string): Promise<string> {
  const backupPath = await ensureWorkbookBackup(filePath);
  const buffer = await wb.xlsx.writeBuffer();
  await replaceWorkbookBytes(filePath, new Uint8Array(buffer));
  return backupPath;
}
