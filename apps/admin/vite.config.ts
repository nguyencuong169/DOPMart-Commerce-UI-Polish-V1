import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { devServerSecurity, frontendSharedFiles } from '../dev-server-security.mjs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { devApiProxy } from '../dev-api-proxy';
const app = fileURLToPath(new URL('.', import.meta.url));
const shared = resolve(app, '..');
export default defineConfig({
  build: { sourcemap: false },
  preview: { ...devServerSecurity(), proxy: devApiProxy },
  plugins: [vue(), tailwindcss()],
  // Prebundle the lazy XLSX reader dependency before opening the file picker in dev.
  optimizeDeps: { include: ['fflate', '@noble/hashes/sha256', '@noble/hashes/utils'] },
  server: {
    ...devServerSecurity(),
    port: Number(process.env.ADMIN_PORT || process.env.VITE_PORT || 5174),
    strictPort: true,
    fs: { allow: [app, resolve(shared, '../node_modules'), ...frontendSharedFiles(shared)] },
    proxy: devApiProxy,
  },
});
