// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import path from "node:path";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { loadEnv } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { OFFLINE_BRAND_ASSETS } from "./src/lib/pwa-assets";

// Server-side code (email routes, server functions) reads non-VITE_ env vars
// from process.env. These are never added to the client bundle.
const serverEnv = loadEnv(process.env.NODE_ENV ?? "development", process.cwd(), "");
Object.assign(process.env, serverEnv);

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    plugins: [VitePWA({
      strategies: "generateSW", outDir: "dist/client", filename: "sw.js",
      injectRegister: null, registerType: "autoUpdate", manifest: false,
      devOptions: { enabled: false },
      includeAssets: OFFLINE_BRAND_ASSETS,
      // autoUpdate defaults to eager activation. Preserve the generated message
      // handler, but let our sole registrar defer activation during student work.
      integration: { beforeBuildServiceWorker(options) { options.workbox.skipWaiting = false; } },
      workbox: {
        navigateFallback: null, clientsClaim: true, cleanupOutdatedCaches: true,
        globPatterns: ["**/*.{js,css,mjs,woff2}"], maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        runtimeCaching: [
          { urlPattern: ({ request, url }) => request.mode === "navigate" && url.origin === self.location.origin && url.pathname === "/" && !url.pathname.startsWith("/~oauth"), handler: "NetworkFirst", options: { networkTimeoutSeconds: 3, cacheableResponse: { statuses: [200] } } },
          { urlPattern: ({ request, url }) => request.destination !== "document" && url.origin === self.location.origin && /^\/assets\/.+-[\w-]{8,}\.(?:js|css|mjs|woff2)$/.test(url.pathname), handler: "CacheFirst", options: { cacheName: "tf-hashed-assets-v1", cacheableResponse: { statuses: [200] } } },
        ],
      },
    })],
    resolve: {
      alias: {
        // Pin every entities import to the hoisted v4.5.0 copy; nested v7 breaks SSR.
        "entities/lib/decode.js": path.resolve(import.meta.dirname, "node_modules/entities/lib/decode.js"),
        "entities/lib/encode.js": path.resolve(import.meta.dirname, "node_modules/entities/lib/encode.js"),
        entities: path.resolve(import.meta.dirname, "node_modules/entities"),
      },
    },
  },
});
