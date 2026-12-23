import path from "node:path";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { defaultSuggestionsFile } from "../main/library/suggestions";
import { readLibraryFile } from "../main/library/libraryStore";
import { createServer } from "./tools";

// Claude starts this file and talks to it over standard input and output. The app fills in these settings.
const dataFolder = process.env.IG_UNF_DATA;
if (!dataFolder) throw new Error("IG_UNF_DATA is not set. Connect Claude again from the ig-unf app.");

serveStdio(() => createServer({
  readLibrary: () => readLibraryFile(path.join(dataFolder, "library.json")),
  suggestionsFile: process.env.IG_UNF_SUGGESTIONS || defaultSuggestionsFile()
}, process.env.IG_UNF_VERSION ?? "0"));
