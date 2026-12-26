import { devServerSecurity, isTrustedDevHost } from "../../dev-server-security.mjs";
import { createServer as createHttpServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { enableStorefrontSwitch, sendStorefrontDocument, storefrontDocument, storefrontVersions } from './storefront-documents.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const prefix = '/__storefront/';
const mode = { v1: 'development', v2: 'storefront-v2', v3: 'storefront-v3' };
const servers = {};
const server = createHttpServer();
async function cleanup() {
  await Promise.all(Object.values(servers).map(vite => vite.close()));
}
try {
  for (const version of storefrontVersions) {
    servers[version] = await createViteServer({
      root, mode: mode[version], base: prefix + version + '/',
      cacheDir: 'node_modules/.vite-storefront-' + version,
      appType: 'custom', server: { middlewareMode: true, hmr: { server, path: "hmr" } },
    });
  }
} catch (error) {
  await cleanup();
  throw error;
}

const main = servers.v1.config.server;
server.on("request", async (req, res) => {
  try {
    if (!isTrustedDevHost(req.headers.host, devServerSecurity())) { res.writeHead(403); res.end("Untrusted development host"); return; }
    const assets = /^\/__storefront\/(v1|v2|v3)\//.exec(req.url ?? '');
    if (assets) return servers[assets[1]].middlewares(req, res);
    const target = storefrontDocument(req);
    if (target) {
      const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
      const document = await servers[target.version].transformIndexHtml('/index.html', enableStorefrontSwitch(html), req.url);
      return sendStorefrontDocument(req, res, document, target.chosen);
    }
    // Backend URLs remain on the original origin. Unprefixed public files are shared.
    if (!/^\/(?:api|uploads)(?:\/|\?|$)/i.test(req.url ?? '')) {
      req.url = prefix + 'v1' + (req.url ?? '/');
    }
    return servers.v1.middlewares(req, res);
  } catch (error) {
    console.error(error);
    res.statusCode = 500;
    res.end('Storefront dev render failed');
  }
});
server.on('error', async error => {
  console.error(error);
  await cleanup();
  process.exitCode = 1;
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    server.close();
    server.closeAllConnections();
    await cleanup();
  });
}
server.listen(main.port ?? 5173, typeof main.host === 'string' ? main.host : '127.0.0.1', () => {
  console.log('DOP Mart Storefront (V1/V2/V3): http://localhost:' + server.address().port);
});
