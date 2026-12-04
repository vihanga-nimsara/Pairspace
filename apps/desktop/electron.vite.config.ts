import { resolve } from "node:path";
import { defineConfig, externalizeDepsPlugin } from "electron-vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { loadEnv } from "vite";

const repoRoot = resolve(__dirname, "../..");
const mode = process.env.NODE_ENV === "production" ? "production" : "development";
const env = loadEnv(mode, repoRoot, "");

// Public Supabase values are baked into the main bundle. The service role key
// must never be here — edge functions get it from Supabase secrets.
const supabaseEnv = {
  "process.env.SUPABASE_URL": JSON.stringify(env.SUPABASE_URL || process.env.SUPABASE_URL || ""),
  "process.env.SUPABASE_ANON_KEY": JSON.stringify(
    env.SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "",
  ),
  // F1 Paddock blog project (public anon key only).
  "process.env.PADDOCK_SUPABASE_URL": JSON.stringify(
    env.PADDOCK_SUPABASE_URL || process.env.PADDOCK_SUPABASE_URL || "",
  ),
  "process.env.PADDOCK_SUPABASE_ANON_KEY": JSON.stringify(
    env.PADDOCK_SUPABASE_ANON_KEY || process.env.PADDOCK_SUPABASE_ANON_KEY || "",
  ),
  "process.env.PADDOCK_SITE_URL": JSON.stringify(
    env.PADDOCK_SITE_URL || process.env.PADDOCK_SITE_URL || "https://www.f1paddocksl.com",
  ),
};

export default defineConfig({
  main: {
    // @pairspace/shared ships TypeScript source; bundle it instead of requiring it.
    plugins: [externalizeDepsPlugin({ exclude: ["@pairspace/shared"] })],
    define: supabaseEnv,
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, "src/main/index.ts"),
          testing: resolve(__dirname, "src/main/testing.ts"),
        },
      },
    },
  },
  preload: {
    define: supabaseEnv,
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: { input: resolve(__dirname, "src/preload/index.ts") },
    },
  },
  renderer: {
    root: resolve(__dirname, "src/renderer"),
    define: supabaseEnv,
    plugins: [react(), tailwindcss()],
    // The repo root still has the Next app's postcss.config.mjs. Vite would walk
    // up and load it, so pin the renderer to no PostCSS plugins (Tailwind 4 runs
    // through its Vite plugin, not PostCSS).
    css: { postcss: { plugins: [] } },
    optimizeDeps: { exclude: ["@pairspace/ui", "@pairspace/shared"] },
    resolve: {
      alias: { "@": resolve(__dirname, "src/renderer/src") },
      dedupe: ["react", "react-dom"],
    },
    server: {
      // design/ lives at the repo root, outside the renderer root.
      fs: { allow: [repoRoot] },
    },
    build: {
      rollupOptions: { input: resolve(__dirname, "src/renderer/index.html") },
    },
  },
});
