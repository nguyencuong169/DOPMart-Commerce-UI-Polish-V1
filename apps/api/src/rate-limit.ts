import { isIP } from 'node:net';
import Redis, { type RedisOptions } from 'ioredis';
import { digest, roles, verifyAccess } from './security.ts';

// Express routes are case-insensitive by default; use the same boundary for API policy.
export function isApiPath(path: string): boolean {
 return /^\/api(?:\/|$)/i.test(path);
}

export class RateLimiter {
 private buckets = new Map<string, { count: number; until: number }>();
 private limit: number;
 private windowMs: number;
 private capacity: number;
 private onFull: 'reject' | 'evict';
 private nextSweepAt = -Infinity;

 constructor(limit = 10, windowMs = 60000, capacity = 10000, onFull: 'reject' | 'evict' = 'reject') {
  this.limit = limit;
  this.windowMs = windowMs;
  this.capacity = Math.max(1, capacity);
  this.onFull = onFull;
 }

 // Reserve one slot while an auth request is in flight. A successful response
 // refunds only this exact window; a late/duplicate finish cannot affect a new one.
 reserve(key: string, now = Date.now()): (() => void) | null {
  if (!this.take(key, now)) return null;
  const bucket = this.buckets.get(key)!;
  let refunded = false;
  return () => {
   if (refunded) return;
   refunded = true;
   if (this.buckets.get(key) !== bucket) return;
   bucket.count = Math.max(0, bucket.count - 1);
   if (bucket.count === 0) this.buckets.delete(key);
  };
 }

 // Bind the reply to this reservation. A delayed Redis result must never
 // change a new window that happens to have the same account key.
 reserveRedis(key: string, now: number) {
  const local = this.takeWithResult(key, now);
  if (!local.allowed) return null;
  const bucket = this.buckets.get(key)!;
  const first = bucket.count === 1;
  const observe = (count: number, ttl: number): number => {
   if (this.buckets.get(key) !== bucket) return 0;
   bucket.count = Math.max(bucket.count, Math.min(this.limit, count));
   const expires = now + Math.max(1, Math.min(this.windowMs, ttl));
   // Another replica may have started the window much earlier. Only the
   // opening reservation can shorten it; keep prior offline usage on reconnect.
   bucket.until = first ? expires : Math.max(bucket.until, expires);
   return Math.max(0, this.limit - bucket.count);
  };
  return { local, observe };
 }

 take(key: string, now = Date.now()): boolean {
  return this.takeWithResult(key, now).allowed;
 }

 takeWithResult(key: string, now = Date.now()): { allowed: boolean; remaining: number } {
  let b = this.buckets.get(key);
  if (!b || b.until <= now) {
   if (b) this.buckets.delete(key);
   if (this.buckets.size >= this.capacity && now >= this.nextSweepAt) {
    this.nextSweepAt=now+Math.min(1000,this.windowMs);
    for (const [k, v] of this.buckets) {
     if (v.until <= now) this.buckets.delete(k);
     else this.nextSweepAt=Math.min(this.nextSweepAt,v.until);
    }
   }
   if (!this.buckets.has(key) && this.buckets.size >= this.capacity) {
    if (this.onFull === 'reject') return { allowed: false, remaining: 0 };
    while (this.buckets.size >= this.capacity) {
     const oldest = this.buckets.keys().next().value;
     if (oldest === undefined) break;
     this.buckets.delete(oldest);
    }
   }
   b = { count: 0, until: now + this.windowMs };
   this.buckets.set(key, b);
  }
  if (b.count >= this.limit) return { allowed: false, remaining: 0 };
  b.count++;
  return { allowed: true, remaining: Math.max(0, this.limit - b.count) };
 }
}

export class SseConnectionLimiter {
 private readonly counts = new Map<string, number>();
 private total = 0;

 private readonly maxPerOwner: number;
 private readonly maxTotal: number;
 constructor(maxPerOwner = 5, maxTotal = 500) {
  this.maxPerOwner = maxPerOwner;
  this.maxTotal = maxTotal;
 }

 acquire(ownerKey: string): boolean {
  if (this.total >= this.maxTotal) return false;
  const current = this.counts.get(ownerKey) ?? 0;
  if (current >= this.maxPerOwner) return false;
  this.counts.set(ownerKey, current + 1);
  this.total++;
  return true;
 }

 release(ownerKey: string): void {
  const current = this.counts.get(ownerKey) ?? 0;
  if (current <= 0) return;
  if (current === 1) this.counts.delete(ownerKey);
  else this.counts.set(ownerKey, current - 1);
  this.total = Math.max(0, this.total - 1);
 }

 activeTotal(): number {
  return this.total;
 }

 activeFor(ownerKey: string): number {
  return this.counts.get(ownerKey) ?? 0;
 }
}

export function clientIp(req: { ip?: string; socket?: { remoteAddress?: string } } | undefined): string {
 const raw = (req?.ip || req?.socket?.remoteAddress || 'unknown').trim();
 return raw.startsWith('::ffff:') ? raw.slice(7) : raw;
}

export function extractBearerToken(req: { headers?: Record<string, string | string[] | undefined> }): string | null {
 const auth = req?.headers?.authorization;
 if (typeof auth !== 'string') return null;
 if (!auth.startsWith('Bearer ')) return null;
 return auth.slice(7);
}

// Trust only cryptographically verified Admin tokens. Customer tokens are opaque
// random session credentials and must be resolved by the server.
export function extractUserIdFromToken(token: string): string | null {
 try { return verifyAccess(token).sub; } catch { return null; }
}

type SessionLookup = (hash: string) => Promise<{customerId:string;expiresAt:Date}|null>;
type StaffSessionLookup = (sid: string) => Promise<{
 staffId: string; expiresAt: Date; revokedAt: Date | null; staff: {active:boolean;role:string};
}|null>;
type LimiterRequest = { ip?: string; socket?: { remoteAddress?: string }; headers?: Record<string, string | string[] | undefined> };

export async function resolveRateLimitIdentity(req: LimiterRequest, lookup?: SessionLookup, staffLookup?: StaffSessionLookup): Promise<string|null> {
 const token = extractBearerToken(req);
 if (!token) return null;
 // Only verify signed Admin JWTs, then check the same session state as StaffGuard.
 // Revoked/inactive sessions must never consume a valid account's quota.
 let staff: ReturnType<typeof verifyAccess> | null = null;
 try { staff = verifyAccess(token); } catch { /* an opaque customer token may follow */ }
 if (staff) {
  if (!staffLookup) return null;
  try {
   const session = await staffLookup(staff.sid);
   return session && session.staffId === staff.sub && !session.revokedAt &&
    session.expiresAt.getTime() > Date.now() && session.staff.active &&
    roles.some(role => role === session.staff.role) ? 'staff:'+staff.sub : null;
  } catch { return null; }
 }
 // randomToken() produces a 43-character base64url value.
 // Never let an arbitrary JWT payload or bearer string create an account bucket.
 if (!lookup || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
 try {
  const session = await lookup(digest(token));
  return session && session.expiresAt.getTime()>Date.now() ? 'customer:'+session.customerId : null;
 } catch {
  // The IP ceiling remains in force; the endpoint will handle auth/DB errors.
  return null;
 }
}

type AuthScope = 'staff-login' | 'staff-refresh' | 'customer-login' | 'customer-register' | 'customer-auth-reauth';
export function authRateLimitScope(path: string): AuthScope | null {
 switch (path.toLowerCase().replace(/\/$/, '')) {
  case '/api/auth/login': return 'staff-login';
  case '/api/auth/refresh': return 'staff-refresh';
  case '/api/customer/login': return 'customer-login';
  case '/api/customer/register': return 'customer-register';
  case '/api/customer/auth-methods/passkeys/enroll/options':
  case '/api/customer/auth-methods/passkeys/revoke': return 'customer-auth-reauth';
  default: return null;
 }
}

/**
 * Office colleagues share one IP. Keep a hard aggregate IP ceiling and a
 * tighter target and failed-attempt bounds so normal logins do not exhaust the office quota.
 * Unknown/malformed inputs share a small IP bucket; raw email/token never forms a key.
 */
export class AuthRateLimiter {
 private readonly ipLimiter: RateLimiter;
 private readonly targetLimiter: RateLimiter;
 private readonly failureLimiter: RateLimiter;
 constructor(ipLimit = 120, targetLimit = 10, windowMs = 60_000, capacity = 10_000, failureLimit = 30) {
  this.ipLimiter = new RateLimiter(ipLimit, windowMs, capacity, 'reject');
  this.targetLimiter = new RateLimiter(targetLimit, windowMs, capacity, 'reject');
  this.failureLimiter = new RateLimiter(failureLimit, windowMs, capacity, 'reject');
 }
 // The failure budget covers both completed 4xx failures and in-flight auth.
 // Without this reservation, a parallel spray can start 120 costly attempts
 // before any response has been counted. Success and unrelated failures refund.
 begin(scope: AuthScope, req: LimiterRequest & {body?:unknown}, now = Date.now()): ((status?: number) => void) | null {
  const ip = clientIp(req);
  const refund = this.failureLimiter.reserve(scope+':'+ip, now);
  if (!refund) return null;
  if (!this.ipLimiter.take(ip, now)) { refund(); return null; }
  const body = req.body && typeof req.body === 'object' ? req.body as Record<string, unknown> : {};
  const raw = scope === 'staff-refresh' ? body.refreshToken : body.email;
  const valid = typeof raw === 'string' && (scope === 'staff-refresh'
   ? /^[A-Za-z0-9_-]{43}$/.test(raw)
   : raw.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(raw.trim()));
  const target = valid ? 'target:'+digest(scope === 'staff-refresh' ? raw as string : (raw as string).trim().toLowerCase()) : 'malformed-ip:'+ip;
  if (!this.targetLimiter.take(scope+':'+target, now)) { refund(); return null; }
  let settled = false;
  return (status?: number) => {
   if (settled) return;
   settled = true;
   // Client disconnected before finish: retain its reservation, otherwise the
   // client could abandon an attempted auth without using the failure budget.
   if (status !== undefined && (status < 400 || status >= 500 || status === 429)) refund();
  };
 }
}

const BOT_UA_PATTERNS = [
 /bot/i, /crawl/i, /spider/i, /slurp/i, /facebookexternalhit/i, /twitterbot/i,
 /linkedinbot/i, /whatsapp/i, /telegrambot/i, /discordbot/i, /slackbot/i,
 /headless/i, /phantom/i, /puppeteer/i, /playwright/i, /selenium/i,
 /python-requests/i, /curl/i, /wget/i, /httpclient/i, /apache-httpclient/i,
 /okhttp/i, /dalvik/i, /scrapy/i, /guzzlehttp/i, /axios/i, /node-fetch/i,
 /go-http-client/i, /java\//i, /ruby\//i, /perl\//i,
];

export function isLikelyBot(userAgent: string | undefined): boolean {
 if (!userAgent || userAgent.length === 0) return true;
 for (const pat of BOT_UA_PATTERNS) {
  if (pat.test(userAgent)) return true;
 }
 return false;
}

const TAKE_LUA = `
local key = KEYS[1]
local limit = tonumber(ARGV[1])
local windowMs = tonumber(ARGV[2])
local current = redis.call('GET', key)
if current == false then
  redis.call('SET', key, 1, 'PX', windowMs)
  return {1, 1, windowMs}
end
current = tonumber(current)
local ttl = redis.call('PTTL', key)
if ttl < 0 then
  redis.call('PEXPIRE', key, windowMs)
  ttl = windowMs
end
if current >= limit then
  return {0, current, ttl}
end
local new = redis.call('INCR', key)
return {1, new, ttl}
`;

export class RedisRateLimiter {
 private client: Redis | null = null;
 private readonly limit: number;
 private readonly windowMs: number;
 private readonly prefix: string;
 private readonly fallback: RateLimiter;

 constructor(limit = 900, windowMs = 60_000, prefix = 'dopmart:rl', url = process.env.REDIS_URL, capacity = 10_000) {
  this.limit = limit;
  this.windowMs = windowMs;
  this.prefix = prefix;
  this.fallback = new RateLimiter(limit, windowMs, capacity, 'reject');
  if (url && url.trim().length > 0) {
   try {
    const opts: RedisOptions = { lazyConnect: true, maxRetriesPerRequest: 0, connectTimeout: 1500,
     commandTimeout: 1500, enableOfflineQueue: false, autoResendUnfulfilledCommands: false,
     retryStrategy: times => Math.min(times * 250, 5000) };
    this.client = new Redis(url, opts);
    this.client.on('error', () => { /* handled by connect/eval fallback */ });
    this.client.connect().catch(() => { /* ioredis retries; local limiter stays active */ });
   } catch {
    this.client = null;
   }
  }
 }

 close(): void {
  this.client?.disconnect();
  this.client = null;
 }

 private key(scope: string, identifier: string): string {
  return `${this.prefix}:${scope}:${identifier}`;
 }

 async take(scope: string, identifier: string, now = Date.now()): Promise<{ allowed: boolean; remaining: number }> {
  // Keep a bounded local shadow even while Redis is healthy. A disconnect
  // must not grant another window's worth of requests on the same instance.
  const localKey = `${scope}:${identifier}`;
  const reservation = this.fallback.reserveRedis(localKey, now);
  if (!reservation) return { allowed: false, remaining: 0 };
  const { local, observe } = reservation;
  if (this.client?.status === 'ready') {
   try {
    const result = await this.client.eval(TAKE_LUA, 1, this.key(scope, identifier), String(this.limit), String(this.windowMs));
    if (Array.isArray(result) && result.length === 3) {
     const [allowed, count, ttl] = result;
     if ((allowed === 0 || allowed === 1) && Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(ttl) && ttl >= 0) {
      const remaining = observe(count, ttl);
      return { allowed: allowed === 1, remaining: allowed === 1 ? remaining : 0 };
     }
    }
   } catch { /* use reserved local quota; reconnect continues in the background */ }
  }
  return local;
 }
}

export class UserRateLimiter {
 private ipLimiter: RateLimiter;
 private userLimiter: RateLimiter;
 private redis: RedisRateLimiter | null = null;
 private useRedis = false;
 private readonly lookup?: SessionLookup;
 private readonly staffLookup?: StaffSessionLookup;

 constructor(ipLimit = 900, userLimit = 300, windowMs = 60_000, capacity = 10_000, redisUrl?: string, lookup?: SessionLookup, staffLookup?: StaffSessionLookup) {
  this.lookup=lookup;
  this.staffLookup=staffLookup;
  this.ipLimiter = new RateLimiter(ipLimit, windowMs, capacity, 'reject');
  this.userLimiter = new RateLimiter(userLimit, windowMs, capacity, 'reject');
  if (redisUrl && redisUrl.trim().length > 0) {
   try {
    this.redis = new RedisRateLimiter(userLimit, windowMs, 'dopmart:rl:user', redisUrl, capacity);
    this.useRedis = true;
   } catch {
    this.redis = null;
   }
  }
 }

 close(): void { this.redis?.close(); }
 async take(req: LimiterRequest, now = Date.now()): Promise<{ allowed: boolean; key: string; limit: 'ip' | 'user' }> {
  const ip = clientIp(req);
  // Preserve the former aggregate office/IP write ceiling even for authenticated traffic.
  if (!this.ipLimiter.take(ip, now)) return { allowed: false, key: `ip:${ip}`, limit: 'ip' };
  const identity = await resolveRateLimitIdentity(req, this.lookup, this.staffLookup);
  if (identity) {
   if (this.useRedis && this.redis) {
    const r = await this.redis.take('user', identity, now);
    return { allowed: r.allowed, key: `user:${identity}`, limit: 'user' };
   }
   const ok = this.userLimiter.take(identity, now);
   return { allowed: ok, key: `user:${identity}`, limit: 'user' };
  }
  return { allowed: true, key: `ip:${ip}`, limit: 'ip' };
 }
}

// Route budgets are deliberately separate: an office-wide login burst cannot consume
// the refresh or registration budget, and SSE reconnects do not exhaust shared reads.
const LOGIN = /^\/api\/(?:auth|customer)\/login\/?$/i;
const CUSTOMER_ALT_AUTH = /^\/api\/customer\/auth-methods\/passkeys\//i;
const REGISTER = /^\/api\/customer\/register\/?$/i;
const REFRESH = /^\/api\/auth\/refresh\/?$/i;
const GUEST_CHECKOUT = /^\/api\/commerce\/guest\/(?:checkout|reconcile)\/?$/i;
const GUEST_STATUS = /^\/api\/commerce\/guest\/status\/?$/i;
const CHECKOUT = /^\/api\/commerce\/(checkout|quote|guest\/(checkout|quote)|group-orders\/[^/]+\/(checkout|quote)|prepaid\/(purchases|claim|claim-preview))\/?$/i;
const UPLOAD = /^\/api\/(commerce\/classifieds\/[^/]+\/images|seller\/(?:logo|products\/(?:import\/(?:preview|commit)|[^/]+\/image))|admin\/(products\/import-row|(products|categories)\/[^/]+\/images))\/?$/i;
const SSE = /^\/api\/(commerce\/(notifications\/events|group-orders\/[^/]+\/events)|admin\/notifications\/events)\/?$/i;
const EXPENSIVE_READ = /^\/api\/(products(?:\/[^/]+)?|combos(?:\/[^/]+)?|commerce\/(?:orders(?:\/rebuy-summary)?|group-orders(?:\/[^/]+)?|voucher-catalog|classifieds(?:\/[^/]+)?)|admin\/(?:dashboard|reports(?:\/.*)?|orders(?:\/[^/]+)?|inventory(?:\/.*)?))\/?$/i;

type Budget = readonly [perIp: number, global: number];
const DEFAULT_BUDGETS = {
 read: [1200, 12000], expensiveRead: [360, 3600], login: [120, 600],
 register: [20, 120], refresh: [180, 1800], guestCheckout: [30, 300], guestStatus: [120, 1200],
 checkout: [180, 1800], upload: [180, 600], sse: [180, 1800],
 write: [900, 9000], other: [180, 1800],
} as const satisfies Record<string, Budget>;
type BudgetName = keyof typeof DEFAULT_BUDGETS;

export function apiBudgetName(method: string, path: string): BudgetName {
 const verb = method.toUpperCase();
 if (verb === 'GET' || verb === 'HEAD') {
  if (SSE.test(path)) return 'sse';
  return EXPENSIVE_READ.test(path) ? 'expensiveRead' : 'read';
 }
 if (verb === 'POST') {
  if (LOGIN.test(path)||CUSTOMER_ALT_AUTH.test(path)) return 'login';
  if (REGISTER.test(path)) return 'register';
  if (REFRESH.test(path)) return 'refresh';
  if (GUEST_CHECKOUT.test(path)) return 'guestCheckout';
  if (GUEST_STATUS.test(path)) return 'guestStatus';
  if (CHECKOUT.test(path)) return 'checkout';
  if (UPLOAD.test(path)) return 'upload';
 }
 if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(verb)) return 'write';
 return 'other';
}

function rateConfig(raw: string | undefined, fallback: number): number {
 if (raw === undefined || raw === '') return fallback;
 const n = Number(raw);
 if (!Number.isSafeInteger(n) || n < 1 || n > 1_000_000) throw new Error('Invalid API rate budget; expected a positive integer');
 return n;
}

export class ApiRatePolicy {
 private readonly buckets = new Map<BudgetName, { perIp: RateLimiter; global: RateLimiter }>();
 private readonly total: RateLimiter;
 constructor(env: NodeJS.ProcessEnv = process.env, windowMs = 60_000) {
  for (const [name, defaults] of Object.entries(DEFAULT_BUDGETS) as [BudgetName, Budget][]) {
   const suffix = name.replace(/[A-Z]/g, c => '_' + c).toUpperCase();
   this.buckets.set(name, {
    perIp: new RateLimiter(rateConfig(env['API_RATE_' + suffix + '_IP'], defaults[0]), windowMs),
    global: new RateLimiter(rateConfig(env['API_RATE_' + suffix + '_GLOBAL'], defaults[1]), windowMs, 1),
   });
  }
  this.total = new RateLimiter(rateConfig(env.API_RATE_TOTAL_GLOBAL, 18000), windowMs, 1);
 }
 take(method: string, path: string, ip: string, now = Date.now()): boolean {
  if (!isApiPath(path)) return true;
  const { perIp, global } = this.buckets.get(apiBudgetName(method, path))!;
  // Do not evict a still-active blocked key to admit another IP. Global counters
  // apply even when many source IPs are used. Rejected attempts don't consume
  // the other shared counters until they pass their narrower budget.
  return perIp.take(ip, now) && global.take('global', now) && this.total.take('global', now);
 }
}


// Trust only explicitly configured proxy addresses/subnets; numeric hops are
// unsafe if the origin is reachable by a shorter network path.
export function resolveTrustProxy(env: NodeJS.ProcessEnv = process.env): false | string[] {
 const raw = env.TRUST_PROXY_CIDRS?.trim();
 const legacy = env.TRUST_PROXY_HOPS?.trim().toLowerCase();
 if (legacy && legacy !== 'false' && legacy !== '0') throw new Error('Use TRUST_PROXY_CIDRS instead of TRUST_PROXY_HOPS');
 if (!raw) return false;
 const ranges = raw.split(',').map(value => value.trim());
 for (const range of ranges) {
  const [addr, mask, ...rest] = range.split('/');
  const family = isIP(addr);
  if (!family || rest.length || mask !== undefined && (!/^\d+$/.test(mask) || +mask < 1 || +mask > (family === 4 ? 32 : 128))) {
   throw new Error('Invalid TRUST_PROXY_CIDRS; use explicit proxy IPs or CIDRs');
  }
 }
 return ranges;
}
