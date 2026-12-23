import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
// @ts-expect-error type error without @types/node package
import process from "node:process";
// @ts-expect-error type error without @types/node package
import { execSync } from "node:child_process";
const host = process.env.TAURI_DEV_HOST;
// The commit this was built from (About shows it as the build): Cloudflare's or GitHub's, else git's own.
const env = process.env, sha = env.WORKERS_CI_COMMIT_SHA || env.CF_PAGES_COMMIT_SHA || env.GITHUB_SHA || (() => { try { return execSync("git rev-parse HEAD").toString(); } catch { return "dev"; } })();

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // onnxruntime's own copy of its runtime isn't shipped: align.ts loads it from the CDN.
  plugins: [react(), tailwindcss(), { name: "no-ort-wasm", generateBundle: (_: unknown, out: Record<string, unknown>) => { for (const f in out) if (/ort-wasm.*\.wasm$/.test(f)) delete out[f]; } },
    // The website's Worker (worker/index.ts) reads the account server's address and public key from here, the same two this build has in it,
    // so link previews can't lose them to how Cloudflare is set up. Both are public: every visitor's app has them.
    { name: "worker-env", apply: "build" as const, generateBundle(this: { emitFile: (f: { type: "asset"; fileName: string; source: string }) => void }) { const e = loadEnv(mode, ".", "VITE_SUPABASE_"); this.emitFile({ type: "asset", fileName: "worker-env.json", source: JSON.stringify({ url: e.VITE_SUPABASE_URL, key: e.VITE_SUPABASE_ANON_KEY }) }); } }],
  define: { __BUILD__: JSON.stringify(sha.trim().slice(0, 7)) },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
