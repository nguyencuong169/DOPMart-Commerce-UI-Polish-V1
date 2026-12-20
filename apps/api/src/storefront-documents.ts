import { extname, resolve } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import type { Request, Response, NextFunction } from 'express';

const cookie = 'dop_storefront_ui';
type Design = 'v1' | 'v2';

export function pickStorefrontDesign(query: unknown, cookies: string | undefined) {
  const chosen: Design | null = query === 'v1' || query === 'v2' ? query : null;
  const remembered = cookies?.split(';').map(part => part.trim())
    .find(part => part.startsWith(cookie + '='))?.slice(cookie.length + 1);
  const version: Design = chosen ?? (remembered === 'v2' ? 'v2' : 'v1');
  return { chosen, version };
}

export function storefrontHtml(storefront: string) {
  const entries = { v1: resolve(storefront, 'index.html'), v2: resolve(storefront, 'index-v2.html') };
  const switchable = existsSync(entries.v2);
  function document(path: string) {
    const html = readFileSync(path, 'utf8');
    return switchable ? html.replace('</head>', '<meta name="dop-storefront-switch" content="enabled"></head>') : html;
  }
  const documents = { v1: document(entries.v1), v2: switchable ? document(entries.v2) : '' };
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path === '/index-v2.html') { res.sendStatus(404); return; }
    if (req.path !== '/index.html' && (
      /^\/(?:api|uploads|docs(?:-json|-yaml)?|assets(?:-v2)?|licenses)(?:\/|$)/i.test(req.path) ||
      extname(req.path) || !req.accepts('html')
    )) return next();

    const { chosen, version } = pickStorefrontDesign(req.query.ui, req.headers.cookie);
    if (switchable && chosen) {
      res.cookie(cookie, chosen, { path: '/', maxAge: 30 * 24 * 60 * 60 * 1000, httpOnly: true, sameSite: 'lax', secure: req.secure });
    }
    res.vary('Cookie');
    res.vary('Accept');
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(documents[switchable ? version : 'v1']);
  };
}
