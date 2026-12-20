export const storefrontVersions = ['v1', 'v2', 'v3'];
const cookie = 'dop_storefront_ui';

export function enableStorefrontSwitch(html) {
  return html.replace('</head>', '<meta name="dop-storefront-switch" content="enabled"></head>');
}

export function storefrontDocument(req) {
  if (!['GET', 'HEAD'].includes(req.method) || !req.url?.startsWith('/') || req.url.startsWith('//')) return;
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== '/index.html' && (
    !req.headers.accept?.includes('text/html') ||
    /\.[^/]+$/.test(url.pathname) ||
    /^\/(?:api|uploads|assets(?:-v[23])?|licenses|docs|__storefront)(?:\/|$)/i.test(url.pathname)
  )) return;
  const query = url.searchParams.get('ui');
  const chosen = storefrontVersions.includes(query) ? query : null;
  const remembered = req.headers.cookie?.split(';').map(part => part.trim())
    .find(part => part.startsWith(cookie + '='))?.slice(cookie.length + 1);
  return { version: chosen ?? (storefrontVersions.includes(remembered) ? remembered : 'v1'), chosen };
}

export function sendStorefrontDocument(req, res, html, chosen) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Cookie, Accept');
  if (chosen) res.setHeader('Set-Cookie', cookie + '=' + chosen + '; Path=/; Max-Age=2592000; SameSite=Lax; HttpOnly');
  res.end(req.method === 'HEAD' ? undefined : html);
}
