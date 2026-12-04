import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = fileURLToPath(new URL("../../../", import.meta.url));
const csp = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
export default defineConfig({ root, envDir: false, envPrefix: [], plugins: [react(), {
  name: "isolated-partners-offers", enforce: "pre",
  resolveId(source, importer) {
    if (!importer || !source.startsWith(".")) return;
    const target = path.resolve(path.dirname(importer.split("?")[0]), source).replace(/\.tsx?$/, "");
    if (target === path.join(root, "src/lib/supabase/client")) return path.join(root, "tests/browser/partners-offers/client.ts");
    if (target === path.join(root, "src/lib/supabase/config")) return path.join(root, "tests/browser/config.ts");
    if (target === path.join(root, "src/lib/cms/currentAccountClient")) return path.join(root, "tests/browser/fakeCurrentAccount.ts");
  },
  configureServer(server) { server.middlewares.use((request, response, next) => {
    response.setHeader("Content-Security-Policy", csp); response.setHeader("X-Content-Type-Options", "nosniff");
    if (/^\/(?:api|rest|auth|storage|functions|realtime|fake-only)(?:\/|$)/.test(request.url ?? "")) { response.statusCode = 403; response.end("BACKEND DISABLED"); return; }
    if (/^\/(?:offers|partners)(?:\/|\?|$)/.test(request.url ?? "")) request.url = "/tests/browser/partners-offers/fixture.html";
    next();
  }); },
}], resolve: { dedupe: ["react", "react-dom"] }, server: { host: "127.0.0.1", port: 4181, strictPort: true, fs: { strict: true, allow: [root], deny: [".env", ".env.*", "**/.git/**", "**/.supabase/**"] } } });
