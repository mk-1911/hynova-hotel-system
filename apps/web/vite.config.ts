// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// Local development: the app runs on http://localhost:8081 and /api is proxied to the FastAPI
// backend at http://127.0.0.1:8000. Because the browser only talks to localhost:8081, the
// HttpOnly session cookie stays first-party (same as the Vercel /api rewrite in production).
// Override the proxy target with DEV_API_PROXY_TARGET if the backend runs elsewhere.
const apiTarget = process.env["DEV_API_PROXY_TARGET"] ?? "http://127.0.0.1:8000";

export default defineConfig({
  vite: {
    server: {
      host: "localhost",
      port: 8081,
      strictPort: true,
      proxy: {
        "/api": { target: apiTarget, changeOrigin: false, secure: false },
      },
    },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
