import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { devApiProxy } from '../../apps/dev-api-proxy'

// Fail fast rather than silently taking an adjacent app's port.
const localServer = {
  host: '0.0.0.0',
  port: 5175,
  strictPort: true,
  proxy: devApiProxy,
}

export default defineConfig({
  base: './',
  plugins: [vue()],
  server: localServer,
  preview: localServer,
  build: { rollupOptions: { output: { manualChunks: { motion: ['gsap','gsap/ScrollTrigger'], framework: ['vue','pinia','vue-router'] } } } },
})
