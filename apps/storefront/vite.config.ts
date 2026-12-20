import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
import { devApiProxy } from "../dev-api-proxy";
import { storefrontModuleId, storefrontSfcPath } from "./storefront-style-paths";
import { enableStorefrontSwitch, sendStorefrontDocument, storefrontDocument } from "./scripts/storefront-documents.mjs";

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
      const relative = storefrontSfcPath(src, id);
      if (!relative || relative.startsWith('design-v2/')) return;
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
        const file = storefrontModuleId(id);
        const other = v2
          ? file.includes('/src/assets/styles/') || file.includes('/src/pages/HomePage.vue')
          : file.includes('/src/assets/styles-v2/') || file.includes('/src/design-v2/');
        if (other) this.error('Opposite Storefront design entered this build: ' + id);
      }
    },
  };
}

// A built preview uses the same entry selector as the normal dev server.
function dualStorefrontPreview(): Plugin {
  return {
    name: 'storefront-dual-preview',
    configurePreviewServer(server) {
      const entries = {
        v1: enableStorefrontSwitch(readFileSync(path.join(__dirname, 'dist-dual', 'index.html'), 'utf8')),
        v2: enableStorefrontSwitch(readFileSync(path.join(__dirname, 'dist-dual', 'index-v2.html'), 'utf8')),
      };
      server.middlewares.use((req, res, next) => {
        const target = storefrontDocument(req);
        if (!target) return next();
        sendStorefrontDocument(req, res, entries[target.version], target.chosen);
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
