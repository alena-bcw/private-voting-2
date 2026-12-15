import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import wasm from "vite-plugin-wasm";
import { nodePolyfills } from "vite-plugin-node-polyfills";

// Studio flavour of the midnight-examples three-phase UI (Vite 8 / Rolldown).
// esnext keeps top-level await native, so no top-level-await plugin.
export default defineConfig({
  // Relative asset URLs: dist/ works at a domain root or under /apps/<id>/.
  base: "./",
  plugins: [
    react(),
    tailwindcss(),
    // The ledger / onchain-runtime packages ship WebAssembly.
    wasm(),
    // Parts of the Midnight SDK reach for Node globals (Buffer, process).
    nodePolyfills({
      include: ["buffer", "process", "util", "crypto", "stream"],
      globals: { Buffer: true, process: true },
    }),
  ],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  build: { target: "esnext" },
  // Pre-bundling breaks the WASM loading in these packages; serve them as-is.
  optimizeDeps: {
    exclude: [
      "@midnightntwrk/ledger-v9",
      "@midnightntwrk/onchain-runtime-v4",
      "@midnightntwrk/midnight-js-protocol",
    ],
  },
  // The compiled contract JS lives in ../contract/managed, outside ui/.
  server: { fs: { allow: [path.resolve(import.meta.dirname, "..")] } },
});
