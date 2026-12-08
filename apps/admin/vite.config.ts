import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({
  plugins: [vue(), tailwindcss()],
  define: {
    'import.meta.env.VITE_API_MODE': JSON.stringify('mock'),
  },
  server: {
    host: '0.0.0.0',
    port: Number(process.env.VITE_PORT || 5174),
    allowedHosts: true,
  },
});
