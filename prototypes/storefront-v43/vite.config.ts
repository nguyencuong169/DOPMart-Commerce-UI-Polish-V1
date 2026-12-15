import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { devApiProxy } from '../../apps/dev-api-proxy'

// Fail fast rather than silently taking an adjacent app's port.
const localServer = {
  host: '0.0.0.0',
  port: 5175,
  strictPort: true,
  proxy: devApiProxy,
}

// Only browser navigations to known transaction routes use the shared SPA.
const commercePath = /^\/live(?:\/(?:login|account|cart|checkout|orders|deals|group-start|group-orders|products|product|group-order\/[A-Za-z0-9_-]{1,200}))?\/?$/
function liveHistory(): Plugin {
 const install = (server: Parameters<NonNullable<Plugin['configureServer']>>[0] | Parameters<NonNullable<Plugin['configurePreviewServer']>>[0]) => {
  server.middlewares.use((req,_res,next)=>{
   const path = (req.url || '').split('?',1)[0]
   if((req.method==='GET'||req.method==='HEAD') && commercePath.test(path)
      && req.headers.accept?.includes('text/html')) req.url='/live/index.html'
   next()
  })
 }
 return {name:'dop-live-history',configureServer:install,configurePreviewServer:install}
}

export default defineConfig({
  base: './',
  plugins: [liveHistory(), vue()],
  server: localServer,
  preview: localServer,
  build: { rollupOptions: { output: { manualChunks: { motion: ['gsap','gsap/ScrollTrigger'], framework: ['vue','pinia','vue-router'] } } } },
})
