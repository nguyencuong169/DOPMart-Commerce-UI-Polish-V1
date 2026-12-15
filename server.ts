import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { apiRouter } from './src/api/routes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const storefrontDir = path.resolve(__dirname, 'apps/storefront');
const storefrontDistDir = path.join(storefrontDir, 'dist');
const uploadsProductsDir = process.env.PRODUCT_IMAGES_ROOT ? path.resolve(process.env.PRODUCT_IMAGES_ROOT) : path.resolve(__dirname, 'apps/api/uploads/products');
const uploadsContentDir = path.resolve(__dirname, 'apps/api/uploads/content');
const uploadsCategoriesDir = process.env.CATEGORY_IMAGES_ROOT ? path.resolve(process.env.CATEGORY_IMAGES_ROOT) : path.resolve(__dirname, 'apps/api/uploads/categories');

async function loadViteCreateServer() {
  const storefrontRequire = createRequire(path.join(storefrontDir, 'package.json'));
  const vitePkgPath = storefrontRequire.resolve('vite/package.json');
  const vitePkg = JSON.parse(fs.readFileSync(vitePkgPath, 'utf8'));
  const nodeExport = vitePkg.exports?.['.']?.import ?? vitePkg.module ?? 'dist/node/index.js';
  const viteEntry = path.resolve(path.dirname(vitePkgPath), nodeExport);
  const viteMod = await import(pathToFileURL(viteEntry).href);
  return viteMod.createServer as typeof import('vite').createServer;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '512kb' }));

  // Serve real uploaded product and category images from apps/api/uploads
  if (fs.existsSync(uploadsProductsDir)) {
    app.use('/uploads/products', express.static(uploadsProductsDir, { index: false, fallthrough: true, dotfiles: 'ignore' }));
  }
  if (fs.existsSync(uploadsCategoriesDir)) {
    app.use('/uploads/categories', express.static(uploadsCategoriesDir, { index: false, fallthrough: true }));
  }
  app.use('/uploads/content', express.static(uploadsContentDir, { index: false, fallthrough: true }));
  // Keep missing images out of the Vite middleware and SPA fallback.
  app.use(['/uploads/products', '/uploads/categories', '/uploads/content'], (_req, res) => {
    res.sendStatus(404);
  });

  // Allow local multi-port development origins (e.g., localhost vs 127.0.0.1 or admin dev port)
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  // Real PostgreSQL-backed API routes
  app.use('/api', apiRouter);

  // Unmatched API routes must always return JSON 404 (never SPA HTML)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  if (!isProd) {
    const vitePromise = (async () => {
      const createViteServer = await loadViteCreateServer();
      const vite = await createViteServer({
        root: storefrontDir,
        configFile: path.join(storefrontDir, 'vite.config.ts'),
        server: {
          middlewareMode: true,
          hmr: false,
          allowedHosts: true,
        },
        appType: 'spa',
      });
      return vite.middlewares;
    })();
    vitePromise.catch((err) => {
      console.error('Failed to initialize Vite middleware:', err);
      process.exit(1);
    });
    app.use((req, res, next) => {
      vitePromise.then((middlewares) => middlewares(req, res, next)).catch(next);
    });
  } else {
    const staticDir = fs.existsSync(storefrontDistDir)
      ? storefrontDistDir
      : path.resolve(__dirname, 'dist');
    app.use(express.static(staticDir));
    app.use((_req, res) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`DOP Mart server listening on http://0.0.0.0:${port}`);
  });

  const shutdown = () => {
    server.close(() => {
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start DOP Mart server:', err);
  process.exit(1);
});
