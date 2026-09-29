import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import type { RunnerSession } from "../../shared/types";
import { getFileSnapshot } from "./xlsxService";
import { replaceWorkbookBytes } from "./workbookSafety";

const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

/** One in-memory checkpoint; only committed after a successful workbook edit. */
export class WorkbookUndo {
  private checkpoint?: { bytes: Buffer; session: RunnerSession; afterHash: string; label: string };

  get label(): string | undefined { return this.checkpoint?.label; }
  clear(): void { this.checkpoint = undefined; }

  async capture(session: RunnerSession) {
    return { bytes: await fs.readFile(session.xlsxPath), session: structuredClone(session) };
  }

  async commit(before: Awaited<ReturnType<WorkbookUndo["capture"]>>, label: string): Promise<void> {
    this.checkpoint = { ...before, label, afterHash: hash(await fs.readFile(before.session.xlsxPath)) };
  }

  async restore(): Promise<RunnerSession> {
    const checkpoint = this.checkpoint;
    if (!checkpoint) throw new Error("No change to undo in this app session.");
    if (hash(await fs.readFile(checkpoint.session.xlsxPath)) !== checkpoint.afterHash) {
      throw new Error("Workbook changed outside the app. Reload it before making more changes; undo cannot overwrite those edits.");
    }
    await replaceWorkbookBytes(checkpoint.session.xlsxPath, checkpoint.bytes);
    const restored = structuredClone(checkpoint.session);
    restored.fileSnapshot = await getFileSnapshot(restored.xlsxPath);
    restored.updatedAt = new Date().toISOString();
    this.clear();
    return restored;
  }
}
