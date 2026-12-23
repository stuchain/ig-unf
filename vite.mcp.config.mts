import { defineConfig } from "vite";

// Packs the Claude connection and its libraries into one file, because Claude runs it outside the app.
export default defineConfig({
  build: { ssr: "src/mcp/server.ts", outDir: "dist-mcp", target: "node20", rollupOptions: { output: { format: "cjs", entryFileNames: "server.js" } } },
  ssr: { noExternal: true }
});
