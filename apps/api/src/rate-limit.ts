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
