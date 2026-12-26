import { gzip } from 'node:zlib';

const COMPRESSIBLE_TYPE = /^(?:text\/(?!event-stream\b)[^;]+|application\/(?:json|javascript|xml|xhtml\+xml|manifest\+json)|image\/svg\+xml)(?:\s*;|$)/i;
const MIN_COMPRESS_BYTES = 1024;
const MAX_COMPRESS_BYTES = 2 * 1024 * 1024;
const MAX_ACTIVE_COMPRESSIONS = 8;

type ExpressLikeReq = {
 method?: string;
 path?: string;
 headers?: Record<string, string | string[] | undefined>;
};
type ExpressLikeRes = {
 statusCode: number;
 headersSent?: boolean;
 destroyed?: boolean;
 getHeader(name: string): string | number | string[] | undefined;
 setHeader(name: string, value: string | number | string[]): void;
 removeHeader(name: string): void;
 send?: (body?: unknown) => unknown;
};

function header(req: ExpressLikeReq, name: string): string {
 const raw = req.headers?.[name];
 return Array.isArray(raw) ? raw.join(',') : raw ?? '';
}
function acceptsGzip(req: ExpressLikeReq): boolean {
 let gzipQuality: number | undefined;
 let wildcardQuality: number | undefined;
 for (const part of header(req,'accept-encoding').split(',')) {
   const [coding, ...params] = part.trim().split(';');
   const token = coding?.trim().toLowerCase();
   if (token !== 'gzip' && token !== '*') continue;
   const q = params.find(p => /^\s*q\s*=/i.test(p));
   const raw = q?.split('=')[1]?.trim();
   const quality = q ? (/^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(raw ?? '') ? Number(raw) : 0) : 1;
   if (token === 'gzip') gzipQuality = Math.max(gzipQuality ?? 0, quality);
   else wildcardQuality = Math.max(wildcardQuality ?? 0, quality);
 }
 return (gzipQuality ?? wildcardQuality ?? 0) > 0;
}

function appendVaryAcceptEncoding(res: ExpressLikeRes) {
 const existing = res.getHeader('Vary');
 if (!existing) {
  res.setHeader('Vary', 'Accept-Encoding');
  return;
 }
 const text = Array.isArray(existing) ? existing.join(', ') : String(existing);
 if (!text.split(',').some(v => ['*','accept-encoding'].includes(v.trim().toLowerCase()))) {
  res.setHeader('Vary', `${text}, Accept-Encoding`);
 }
}

// The UI selector is not an authentication credential. Only accept its exact
// harmless value on known anonymous catalog routes; every other cookie fails closed.
function hasSensitiveCookies(req: ExpressLikeReq): boolean {
 const cookies = header(req,'cookie').trim();
 if (!cookies) return false;
 if (!/^\/api\/(?:products(?:\/[^/]+)?|categories)\/?$/i.test(req.path ?? '')) return true;
 return !/^dop_storefront_ui=v[123]$/.test(cookies);
}

/** Compress buffered public reads only: no authenticated payloads, Range, SSE
 * streams or responses explicitly forbidding transformation. */
export function httpCompression() {
 let active = 0;
 return (req: ExpressLikeReq, res: ExpressLikeRes, next: () => void) => {
  if (req.method !== 'GET' || header(req,'range') || header(req,'authorization') || hasSensitiveCookies(req) ||
      /\bno-transform\b/i.test(header(req,'cache-control')) || typeof res.send !== 'function') {
   next();
   return;
  }
  const originalSend = res.send.bind(res);
  res.send = function patchedSend(body?: unknown) {
   if (body === undefined || body === null || res.statusCode !== 200 || res.getHeader('Content-Encoding') ||
       /\bno-transform\b/i.test(String(res.getHeader('Cache-Control') ?? '')) ||
       !COMPRESSIBLE_TYPE.test(String(res.getHeader('Content-Type') ?? ''))) {
    return originalSend(body);
   }
   const buf = Buffer.isBuffer(body) ? body : typeof body === 'string' ? Buffer.from(body, 'utf8') : null;
   if (!buf || buf.length < MIN_COMPRESS_BYTES || buf.length > MAX_COMPRESS_BYTES) return originalSend(body);
   appendVaryAcceptEncoding(res);
   if (!acceptsGzip(req) || active >= MAX_ACTIVE_COMPRESSIONS) return originalSend(body);
   active++;
   gzip(buf, { level: 4 }, (err, compressed) => {
    active--;
    if (res.destroyed || res.headersSent) return;
    if (err || compressed.length >= buf.length) { originalSend(body); return; }
    res.setHeader('Content-Encoding', 'gzip');
    res.removeHeader('Content-Length');
    res.removeHeader('ETag');
    originalSend(compressed);
   });
   return res;
  };
  next();
 };
}
