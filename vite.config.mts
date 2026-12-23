import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/** Built pages may only load the app's own files. The development server needs inline scripts, so it is left out there. */
const contentSecurityPolicy: Plugin = {
  name: "content-security-policy",
  apply: "build",
  transformIndexHtml: () => [{
    tag: "meta",
    attrs: { "http-equiv": "Content-Security-Policy", content: "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'" },
    injectTo: "head-prepend"
  }]
};

export default defineConfig({
  // The built page is opened from disk, where absolute paths would point at the root of the drive.
  base: "./",
  plugins: [react(), contentSecurityPolicy]
});
