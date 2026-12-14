import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
import { devApiProxy } from "../dev-api-proxy";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  server: {
    host: "0.0.0.0",
    port: Number(process.env.STOREFRONT_PORT || process.env.VITE_PORT || 5173),
    strictPort: true,
    allowedHosts: true,
    proxy: devApiProxy,
    hmr: false,
    fs: {
      allow: [repoRoot],
    },
  },
});
