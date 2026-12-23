import fs from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";

/** Writes the file that Claude's desktop app installs as an extension, already pointed at this person's data. */
export async function writeClaudeExtension(target: string, options: { serverFile: string; dataFolder: string; suggestionsFile: string; version: string }): Promise<void> {
  const manifest = {
    manifest_version: "0.3",
    name: "ig-unf",
    display_name: "ig-unf",
    version: options.version,
    description: "Read your Instagram lists from ig-unf and suggest who to unfollow",
    long_description: "Claude can read the lists in your ig-unf app and suggest decisions. You approve each one in the app. Nothing is changed on Instagram.",
    author: { name: "ig-unf" },
    server: {
      type: "node",
      entry_point: "server.js",
      mcp_config: {
        command: "node",
        args: ["${__dirname}/server.js"],
        env: { IG_UNF_DATA: options.dataFolder, IG_UNF_SUGGESTIONS: options.suggestionsFile, IG_UNF_VERSION: options.version }
      }
    },
    tools: [
      { name: "get_overview", description: "Show the sizes of your lists" },
      { name: "list_accounts", description: "Read the accounts in a list" },
      { name: "suggest_decisions", description: "Suggest decisions for you to approve in the app" }
    ],
    compatibility: { platforms: ["darwin", "win32"] }
  };
  const zip = new JSZip();
  zip.file("manifest.json", JSON.stringify(manifest, null, 2));
  zip.file("server.js", await fs.readFile(options.serverFile));
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
}
