import fs from "node:fs";

// Prints the CHANGELOG section of one version. Fails when it is missing, so no version is released without notes.
const version = process.argv[2];
const section = fs.readFileSync("CHANGELOG.md", "utf8").split(/^## /m).find((part) => part.split(/\r?\n/)[0].trim() === version);
const notes = section?.split(/\r?\n/).slice(1).join("\n").trim();
if (!notes) {
  console.error(`CHANGELOG.md has no section for ${version}.`);
  process.exit(1);
}
console.log(notes);
