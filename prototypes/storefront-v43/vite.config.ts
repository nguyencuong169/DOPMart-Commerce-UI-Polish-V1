import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { devServerSecurity, frontendSharedFiles, importWorkbookFiles } from '../../apps/dev-server-security.mjs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { cpSync } from 'node:fs'
import { devApiProxy } from '../../apps/dev-api-proxy'

// Fail fast rather than silently taking an adjacent app's port.
const app = fileURLToPath(new URL('.', import.meta.url))
const shared = resolve(app, '../../apps')
const localServer = {
  ...devServerSecurity(),
  port: 5175,
  strictPort: true,
  proxy: devApiProxy,
  fs: { allow: [app, resolve(shared, '../node_modules'), resolve(shared, 'storefront/src'), ...importWorkbookFiles(shared), resolve(shared, 'api/src/sale-unit.ts'), ...frontendSharedFiles(shared)] },
}

// Old bookmarks must lead to V43 routes, never to the retired storefront bundle.
const aliases: Record<string,string> = {
 '/live':'trang-chu','/live/cart':'gio-hang','/live/checkout':'nhan-hang','/live/orders':'don-hang',
 '/live/deals':'voucher','/live/account':'tai-khoan','/live/login':'dang-nhap','/live/group-start':'dat-hang-nhom',
 '/live/group-orders':'dat-hang-nhom','/live/products':'san-pham','/live/product':'san-pham',
}
function liveHistory(): Plugin {
 const install = (server: Parameters<NonNullable<Plugin['configureServer']>>[0] | Parameters<NonNullable<Plugin['configurePreviewServer']>>[0]) => {
  server.middlewares.use((req,res,next)=>{
   if((req.method!=='GET'&&req.method!=='HEAD')||!req.headers.accept?.includes('text/html'))return next()
   const url=new URL(req.url||'/', 'http://local.invalid')
   const path=url.pathname.replace(/\/$/,'')
   const invite=/^\/(?:live\/)?group-order\/([A-Za-z0-9_-]{1,200})$/.exec(path)
   let hash=invite?'tham-gia/'+invite[1]:aliases[path]
   if(!hash)return next()
   if(path==='/live/login'&&url.searchParams.get('mode')==='register')hash='dang-ky'
   if(path==='/live/account')hash=({addresses:'so-dia-chi',profile:'ho-so',vouchers:'vi-voucher',wishlist:'yeu-thich',payments:'phuong-thuc-thanh-toan',notifications:'cai-dat-thong-bao'} as Record<string,string>)[url.searchParams.get('tab')||'']||hash
   const order=url.searchParams.get('order')
   if(path==='/live/orders'){
    if(order&&/^[A-Za-z0-9_-]{1,100}$/.test(order))hash+='/' + order + (url.searchParams.get('rebuy')==='1'?'/mua-lai':'')
    else if(url.searchParams.get('status')==='active')hash+='?trang-thai=dang-xu-ly'
   }
   res.statusCode=302
   res.setHeader('Location','/#'+hash)
   res.end()
  })
 }
 return {name:'dop-v43-native-history',configureServer:install,configurePreviewServer:install}
}

// Opt-in artifact with no raw design downloads. QA/default build remains unchanged.
function publicReleaseAssets(): Plugin {
 return { name: 'public-release-assets', apply:'build', writeBundle(options) {
  const target = options.dir || resolve(app,'dist-public')
  for (const file of ['OFL.txt','robots.txt','danh-muc']) cpSync(resolve(app,'public',file), resolve(target,file), { recursive: true })
 } }
}
export default defineConfig(({mode}) => ({
  base: './',
  // Reused Storefront controls need a compile-time design discriminator.
  // V43 deliberately retains its native styling/interaction branches.
  define: { __STOREFRONT_DESIGN__: JSON.stringify('v43') },
  ...(mode === 'public-release' ? { publicDir: false } : {}),
  plugins: [liveHistory(), vue(), ...(mode === 'public-release' ? [publicReleaseAssets()] : [])],
  resolve: {
    dedupe: ['vue'],
    alias: { '@storefront-pack-design': resolve(shared, 'storefront/src/utils/inactivePackCardDesign.ts') },
  },
  server: localServer,
  preview: localServer,
  build: { sourcemap:false, ...(mode === 'public-release' ? {outDir:'dist-public'} : {}), rollupOptions: { output: { manualChunks: { motion: ['gsap','gsap/ScrollTrigger'], framework: ['vue','pinia','vue-router'] } } } },
}))
