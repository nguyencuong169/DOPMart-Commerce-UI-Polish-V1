import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
import { devApiProxy } from "../dev-api-proxy";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

// Shared Vue templates keep behavior; V2 replaces every reached scoped sheet with
// its own file before Vue compiles. Missing sheets fail the build, never fall back to V1.
function isolateV2ComponentStyles(): Plugin {
  const src = path.resolve(__dirname, 'src');
  return {
    name: 'storefront-v2-component-styles',
    enforce: 'pre',
    transform(source, id) {
      if (!id.endsWith('.vue') || !id.startsWith(src + path.sep)) return;
      const relative = path.relative(src, id).split(path.sep).join('/');
      if (relative.startsWith('design-v2/')) return;
      return source.replace(/<style\b([^>]*)>[\s\S]*?<\/style>/g, (_, attrs: string) => {
        if (attrs.trim() !== 'scoped') throw new Error('Declare a V2 sheet for ' + relative);
        const stylesheet = 'assets/styles-v2/sfc/' + relative.replace(/\.vue$/, '.css');
        if (!existsSync(path.join(src, stylesheet))) throw new Error('Missing isolated V2 CSS: ' + stylesheet);
        return '<style scoped src="/src/' + stylesheet + '"></style>';
      });
    },
  };
}

function assertDesignBoundary(v2: boolean): Plugin {
  return {
    name: 'storefront-design-boundary',
    generateBundle() {
      for (const id of this.getModuleIds()) {
        const file = id.split(path.sep).join('/');
        const other = v2
          ? file.includes('/src/assets/styles/') || file.includes('/src/pages/HomePage.vue')
          : file.includes('/src/assets/styles-v2/') || file.includes('/src/design-v2/');
        if (other) this.error('Opposite Storefront design entered this build: ' + id);
      }
    },
  };
}

// Optional local review only. Select the document on the server before any CSS or JS loads.
function dualStorefrontPreview(): Plugin {
  const cookie = 'dop_storefront_ui';
  return {
    name: 'storefront-dual-preview',
    configurePreviewServer(server) {
      const entries = Object.fromEntries(['v1','v2'].map((version) => {
        const dir = version === 'v1' ? 'dist' : 'dist-v2';
        const source = readFileSync(path.join(__dirname, dir, 'index.html'), 'utf8');
        return [version, source.replace('</head>', '<meta name="dop-storefront-switch" content="enabled"></head>')];
      }));
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/') || (req.method !== 'GET' && req.method !== 'HEAD')) return next();
        const url = new URL('http://localhost' + req.url);
        if (url.pathname !== '/index.html' && (!req.headers.accept?.includes('text/html')
          || path.posix.extname(url.pathname) || /^\/(?:api|uploads|assets(?:-v2)?|licenses|docs)(?:\/|$)/i.test(url.pathname))) return next();
        const query = url.searchParams.get('ui');
        const chosen = query === 'v1' || query === 'v2' ? query : null;
        const remembered = req.headers.cookie?.split(';').map(part => part.trim())
          .find(part => part.startsWith(cookie + '='))?.slice(cookie.length + 1);
        const version = chosen ?? (remembered === 'v2' ? 'v2' : 'v1');
        res.setHeader('Content-Type','text/html; charset=utf-8');
        res.setHeader('Cache-Control','no-store');
        res.setHeader('Vary','Cookie, Accept');
        if (chosen) res.setHeader('Set-Cookie',cookie + '=' + chosen + '; Path=/; Max-Age=2592000; SameSite=Lax; HttpOnly');
        res.end(req.method === 'HEAD' ? undefined : entries[version]);
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const v2 = mode === 'storefront-v2';
  const dual = mode === 'storefront-dual';
  const styleRoot = v2 ? 'src/assets/styles-v2' : 'src/assets/styles';
  return {
  define: { __STOREFRONT_DESIGN__: JSON.stringify(v2 ? 'v2' : 'v1') },
  resolve: { alias: {
    '@storefront-design.css': path.resolve(__dirname, styleRoot, 'main.css'),
    '@storefront-cart-workspace.css': path.resolve(__dirname, styleRoot, 'pages/cart-workspace.css'),
    '@storefront-group-studio.css': path.resolve(__dirname, styleRoot, 'pages/group-studio.css'),
    '@storefront-home.vue': path.resolve(__dirname, v2 ? 'src/design-v2/StageHome.vue' : 'src/pages/HomePage.vue'),
    '@storefront-combo-stage.vue': path.resolve(__dirname, v2 ? 'src/design-v2/ComboStage.vue' : 'src/components/common/InactiveComboStage.vue'),
  } },
  build: { outDir: dual ? 'dist-dual' : v2 ? 'dist-v2' : 'dist', assetsDir: v2 ? 'assets-v2' : 'assets', manifest: true },
  plugins: [...(v2 ? [isolateV2ComponentStyles()] : []), vue(), tailwindcss(), assertDesignBoundary(v2), ...(dual ? [dualStorefrontPreview()] : [])],
  preview: { proxy: devApiProxy, strictPort: true },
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
  };
});
