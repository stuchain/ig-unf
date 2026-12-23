import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

/** One file of a release, as listed in latest-mac.yml. */
export interface ReleaseFile {
  url: string;
  sha512: string;
}

/**
 * Downloads the disk image of a new version. macOS only lets an app replace itself when it has a paid
 * Apple certificate, so on a Mac the app fetches and checks the new version and you drag it into place.
 */
export async function downloadMacUpdate(options: {
  releaseUrl: string; files: ReleaseFile[]; arch: string; folder: string; fetch: (url: string) => Promise<Response>;
}): Promise<string> {
  const file = options.files.find(({ url }) => url.endsWith(`-mac-${options.arch}.dmg`));
  if (!file) throw new Error("The new version has no download for this Mac.");
  const name = path.posix.basename(file.url);
  const response = await options.fetch(`${options.releaseUrl}/${encodeURIComponent(name)}`);
  if (!response.ok) throw new Error(`The new version could not be downloaded (${response.status}). Try again later.`);
  const content = Buffer.from(await response.arrayBuffer());
  if (createHash("sha512").update(content).digest("base64") !== file.sha512) throw new Error("The download was damaged. Try again.");
  await fs.mkdir(options.folder, { recursive: true });
  const target = path.join(options.folder, name);
  await fs.writeFile(target, content);
  return target;
}
