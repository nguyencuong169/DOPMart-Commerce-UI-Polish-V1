import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from 'tailwindcss'
import autoprefixer from 'autoprefixer'
import tailwindConfig from './tailwind.config'

// Standalone concept app. Port 5180 is deliberately distinct from the
// DOPMart services (3000 / 5173 / 5714) that live in the same VM.
export default defineConfig({
  plugins: [vue()],
  css: {
    postcss: {
      plugins: [tailwindcss(tailwindConfig), autoprefixer()],
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5180,
    host: '0.0.0.0',
    allowedHosts: true,
  },
  preview: {
    port: 5180,
    host: '0.0.0.0',
    allowedHosts: true,
  },
})
