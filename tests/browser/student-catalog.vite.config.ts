/** Local presentation entry only. No application Auth aliases or session controls. */
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../", import.meta.url));
const csp = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; worker-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
export default defineConfig({
  root, envDir: false, envPrefix: [],
  plugins: [react(), {
    name: "isolated-student-catalog",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        response.setHeader("Content-Security-Policy", csp);
        response.setHeader("X-Content-Type-Options", "nosniff");
        if (/^\/(?:api|rest|auth|storage|functions|realtime|fake-only)(?:\/|$)/.test(request.url ?? "")) {
          response.statusCode = 403;
          response.end("NETWORK BACKEND DISABLED");
          return;
        }
        next();
      });
    },
  }],
  resolve: { dedupe: ["react", "react-dom"] },
  server: {
    host: "127.0.0.1", port: 4179, strictPort: true,
    headers: { "Content-Security-Policy": csp },
    fs: { strict: true, allow: [root], deny: [".env", ".env.*", "**/.git/**", "**/.supabase/**"] },
  },
});
