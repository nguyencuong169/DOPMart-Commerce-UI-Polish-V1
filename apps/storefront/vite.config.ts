import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
import { devServerSecurity, frontendSharedFiles, importWorkbookFiles } from "../dev-server-security.mjs";
import { devApiProxy } from "../dev-api-proxy";
import { storefrontModuleId, storefrontSfcPath } from "./storefront-style-paths";
import { enableStorefrontSwitch, sendStorefrontDocument, storefrontDocument } from "./scripts/storefront-documents.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");

type Design = 'v1' | 'v2' | 'v3';

// Shared Vue templates keep behavior; V2 and V3 each replace every reached scoped sheet with
// their own file before Vue compiles. Missing sheets fail the build, never fall back to V1.
function isolateComponentStyles(design: 'v2' | 'v3'): Plugin {
  const src = path.resolve(__dirname, 'src');
  return {
    name: `storefront-${design}-component-styles`,
    enforce: 'pre',
    transform(source, id) {
      const relative = storefrontSfcPath(src, id);
      if (!relative || relative.startsWith(`design-${design}/`)) return;
      return source.replace(/<style\b([^>]*)>[\s\S]*?<\/style>/g, (_, attrs: string) => {
        if (attrs.trim() !== 'scoped') throw new Error(`Declare a ${design.toUpperCase()} sheet for ` + relative);
        const stylesheet = `assets/styles-${design}/sfc/` + relative.replace(/\.vue$/, '.css');
        if (!existsSync(path.join(src, stylesheet))) throw new Error(`Missing isolated ${design.toUpperCase()} CSS: ` + stylesheet);
        return '<style scoped src="/src/' + stylesheet + '"></style>';
      });
    },
  };
}

function assertDesignBoundary(design: Design): Plugin {
  const owned: Record<Design, string[]> = {
    v1: ['/src/assets/styles/', '/src/pages/HomePage.vue'],
    v2: ['/src/assets/styles-v2/', '/src/design-v2/'],
    v3: ['/src/assets/styles-v3/', '/src/design-v3/'],
  };
  const others = (Object.keys(owned) as Design[]).filter(name => name !== design).flatMap(name => owned[name]);
  return {
    name: 'storefront-design-boundary',
    generateBundle() {
      for (const id of this.getModuleIds()) {
        const file = storefrontModuleId(id);
        if (others.some(part => file.includes(part))) this.error('Opposite Storefront design entered this build: ' + id);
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
        v3: enableStorefrontSwitch(readFileSync(path.join(__dirname, 'dist-dual', 'index-v3.html'), 'utf8')),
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
  const design: Design = mode === 'storefront-v3' ? 'v3' : mode === 'storefront-v2' ? 'v2' : 'v1';
  // V1 has no stage of its own; its build drops the routes that would import one.
  const stage = design === 'v3' ? 'src/design-v3' : 'src/design-v2';
  const dual = mode === 'storefront-dual';
  const suffix = design === 'v1' ? '' : '-' + design;
  const styleRoot = 'src/assets/styles' + suffix;
  return {
  define: { __STOREFRONT_DESIGN__: JSON.stringify(design) },
  resolve: { alias: {
    '@storefront-design.css': path.resolve(__dirname, styleRoot, 'main.css'),
    '@storefront-cart-workspace.css': path.resolve(__dirname, styleRoot, 'pages/cart-workspace.css'),
    '@storefront-group-studio.css': path.resolve(__dirname, styleRoot, 'pages/group-studio.css'),
    '@storefront-home.vue': path.resolve(__dirname, design === 'v1' ? 'src/pages/HomePage.vue' : stage + '/StageHome.vue'),
    '@storefront-combo-stage.vue': path.resolve(__dirname, design === 'v1' ? 'src/components/common/InactiveComboStage.vue' : stage + '/ComboStage.vue'),
    '@storefront-pack-card': path.resolve(__dirname, design === 'v3' ? 'src/design-v3/PackStageCard.vue' : 'src/utils/inactivePackCard.ts'),
    '@storefront-pack-design': path.resolve(__dirname, design === 'v3' ? 'src/design-v3/packCardDesign.ts' : 'src/utils/inactivePackCardDesign.ts'),
    '@storefront-pack-tone': path.resolve(__dirname, design === 'v3' ? 'src/design-v3/packTone.ts' : 'src/utils/inactivePackTone.ts'),
    '@storefront-stage': path.resolve(__dirname, stage),
  } },
  build: { outDir: dual ? 'dist-dual' : 'dist' + suffix, assetsDir: 'assets' + suffix, manifest: true, sourcemap: false },
  plugins: [...(design === 'v1' ? [] : [isolateComponentStyles(design)]), vue(), tailwindcss(), assertDesignBoundary(design), ...(dual ? [dualStorefrontPreview()] : [])],
  preview: { ...devServerSecurity(), proxy: devApiProxy, strictPort: true },
  server: {
    ...devServerSecurity(),
    port: Number(process.env.STOREFRONT_PORT || process.env.VITE_PORT || 5173),
    strictPort: true,
    proxy: devApiProxy,
    hmr: false,
    fs: {
      allow: [__dirname, path.join(repoRoot, "node_modules"), ...importWorkbookFiles(path.join(repoRoot, "apps")), ...frontendSharedFiles(path.join(repoRoot, "apps"))],
    },
  },
  };
});
