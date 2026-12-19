import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { devApiProxy } from '../dev-api-proxy';
export default defineConfig({
  plugins: [vue(), tailwindcss()],
  // Prebundle the lazy XLSX reader dependency before opening the file picker in dev.
  optimizeDeps: { include: ['fflate', '@noble/hashes/sha256', '@noble/hashes/utils'] },
  server: {
    host: '0.0.0.0',
    port: Number(process.env.ADMIN_PORT || process.env.VITE_PORT || 5174),
    strictPort: true,
    allowedHosts: true,
    proxy: devApiProxy,
  },
});
