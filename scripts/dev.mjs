// Starts the app with live reload: Vite serves the screens, and TypeScript compiles the main process once.
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { build, createServer } from "vite";

const require = createRequire(import.meta.url);
const compiled = spawnSync(process.execPath, [require.resolve("typescript/bin/tsc"), "-p", "tsconfig.electron.json"], { stdio: "inherit" });
if (compiled.status !== 0) process.exit(compiled.status ?? 1);

await build({ configFile: "vite.mcp.config.mts", logLevel: "warn" });
const server = await createServer({ server: { host: "127.0.0.1", port: 5173 } });
await server.listen();
const url = server.resolvedUrls.local[0];
const electron = spawn(process.execPath, [require.resolve("electron/cli.js"), "."], { stdio: "inherit", env: { ...process.env, VITE_DEV_SERVER_URL: url } });
electron.on("exit", async (code) => { await server.close(); process.exit(code ?? 0); });
