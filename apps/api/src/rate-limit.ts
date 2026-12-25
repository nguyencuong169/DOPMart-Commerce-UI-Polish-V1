import Redis, { type RedisOptions } from 'ioredis';

export class RateLimiter {
 private buckets = new Map<string, { count: number; until: number }>();
 private limit: number;
 private windowMs: number;
 private capacity: number;
 private onFull: 'reject' | 'evict';

 constructor(limit = 10, windowMs = 60000, capacity = 10000, onFull: 'reject' | 'evict' = 'reject') {
  this.limit = limit;
  this.windowMs = windowMs;
  this.capacity = Math.max(1, capacity);
  this.onFull = onFull;
 }

 take(key: string, now = Date.now()): boolean {
  let b = this.buckets.get(key);
  if (!b || b.until <= now) {
   if (b) this.buckets.delete(key);
   if (this.buckets.size >= this.capacity) {
    for (const [k, v] of this.buckets) {
     if (v.until <= now) this.buckets.delete(k);
    }
   }
   if (!this.buckets.has(key) && this.buckets.size >= this.capacity) {
    if (this.onFull === 'reject') return false;
    while (this.buckets.size >= this.capacity) {
     const oldest = this.buckets.keys().next().value;
     if (oldest === undefined) break;
     this.buckets.delete(oldest);
    }
   }
   b = { count: 0, until: now + this.windowMs };
   this.buckets.set(key, b);
  }
  if (b.count >= this.limit) return false;
  b.count++;
  return true;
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

export function extractUserIdFromToken(token: string): string | null {
 try {
  const parts = token.split('.');
  if (parts.length < 2) return null;
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  if (typeof payload.sub === 'string' && payload.sub.length > 0) return payload.sub;
  return null;
 } catch {
  return null;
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
local now = tonumber(ARGV[3])
local current = redis.call('GET', key)
if current == false then
  redis.call('SET', key, 1)
  redis.call('PEXPIRE', key, windowMs)
  return 1
end
current = tonumber(current)
if current >= limit then
  return 0
end
local new = redis.call('INCR', key)
return new
`;

export class RedisRateLimiter {
 private client: Redis | null = null;
 private connected = false;
 private readonly limit: number;
 private readonly windowMs: number;
 private readonly prefix: string;
 private fallback: RateLimiter;

 constructor(limit = 900, windowMs = 60_000, prefix = 'dopmart:rl') {
  this.limit = limit;
  this.windowMs = windowMs;
  this.prefix = prefix;
  this.fallback = new RateLimiter(limit, windowMs, 10_000, 'evict');
  const url = process.env.REDIS_URL;
  if (url && url.trim().length > 0) {
   try {
    const opts: RedisOptions = { lazyConnect: true, maxRetriesPerRequest: 1, connectTimeout: 1500 };
    this.client = new Redis(url, opts);
    this.client.connect().then(() => { this.connected = true; }).catch(() => { this.connected = false; this.client = null; });
   } catch {
    this.client = null;
   }
  }
 }

 private key(scope: string, identifier: string): string {
  return `${this.prefix}:${scope}:${identifier}`;
 }

 async take(scope: string, identifier: string, now = Date.now()): Promise<{ allowed: boolean; remaining: number }> {
  if (this.client && this.connected) {
   try {
    const count = await this.client!.eval(TAKE_LUA, 1, this.key(scope, identifier), String(this.limit), String(this.windowMs), String(now));
    if (count === 0) return { allowed: false, remaining: 0 };
    return { allowed: true, remaining: Math.max(0, this.limit - Number(count)) };
   } catch {
    this.connected = false;
    this.client = null;
   }
  }
  const ok = this.fallback.take(`${scope}:${identifier}`, now);
  return { allowed: ok, remaining: ok ? Math.max(0, this.limit - 1) : 0 };
 }
}

export class UserRateLimiter {
 private ipLimiter: RateLimiter;
 private userLimiter: RateLimiter;
 private redis: RedisRateLimiter | null = null;
 private useRedis = false;

 constructor(ipLimit = 900, userLimit = 300, windowMs = 60_000, capacity = 10_000, redisUrl?: string) {
  this.ipLimiter = new RateLimiter(ipLimit, windowMs, capacity, 'evict');
  this.userLimiter = new RateLimiter(userLimit, windowMs, capacity, 'reject');
  if (redisUrl && redisUrl.trim().length > 0) {
   try {
    this.redis = new RedisRateLimiter(userLimit, windowMs, 'dopmart:rl:user');
    this.useRedis = true;
   } catch {
    this.redis = null;
   }
  }
 }

 async take(req: { ip?: string; socket?: { remoteAddress?: string } | undefined; headers?: Record<string, string | string[] | undefined> | undefined }, now = Date.now()): Promise<{ allowed: boolean; key: string; limit: 'ip' | 'user' }> {
  const ip = clientIp(req);
  const token = extractBearerToken(req);
  const userId = token ? extractUserIdFromToken(token) : null;

  if (userId) {
   if (this.useRedis && this.redis) {
    const r = await this.redis.take('user', userId, now);
    return { allowed: r.allowed, key: `user:${userId}`, limit: 'user' };
   }
   const ok = this.userLimiter.take(`user:${userId}`, now);
   return { allowed: ok, key: `user:${userId}`, limit: 'user' };
  }
  const ok = this.ipLimiter.take(ip, now);
  return { allowed: ok, key: `ip:${ip}`, limit: 'ip' };
 }
}
