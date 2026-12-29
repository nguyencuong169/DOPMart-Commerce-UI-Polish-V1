import { HttpException, HttpStatus, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Client } from 'pg';
import { Subject, auditTime, concatMap, filter, finalize, interval, map, merge, of, takeUntil, takeWhile, timer } from 'rxjs';
import { Prisma } from '@prisma/client';
import { SseConnectionLimiter } from './rate-limit';

const channel = 'dopmart_notification_events';
const dashboardScopes = ['orders', 'stock', 'finance', 'prepaid'] as const;
export type DashboardScope = typeof dashboardScopes[number];
type InboxAudience = { type: 'customer' | 'staff'; id: string };
type Audience = InboxAudience & { inbox?: boolean; dashboard?: readonly DashboardScope[] };
const commerceScopes = ['orders', 'wallet', 'cart', 'preferences', 'wishlist', 'prepaid'] as const;
type CommerceScope = typeof commerceScopes[number];
type Invalidation = { type: 'group'; id: string } | { type: 'commerce'; id: string; scope: CommerceScope } | InboxAudience | { type: 'staff-all' } | { type: 'resync' } | { type: 'dashboard'; scope: DashboardScope };
type Signal = 'customer-resync' | `customer-${CommerceScope}` | 'sync' | 'heartbeat' | 'dashboard-resync' | `dashboard-${DashboardScope}`;

export function adminDashboardScopes(role: string): readonly DashboardScope[] {
  if (role === 'SUPER_ADMIN' || role === 'STORE_MANAGER') return dashboardScopes;
  if (role === 'SALES_STAFF') return ['orders'];
  if (role === 'WAREHOUSE_STAFF') return ['stock'];
  return [];
}

export async function publishDashboardChanges(tx: Prisma.TransactionClient, ...scopes: DashboardScope[]) {
  if (!scopes.length) return;
  await tx.$queryRaw`
    SELECT 1 FROM (
      SELECT pg_notify(${channel}, json_build_object('type', 'dashboard', 'scope', scope)::text)
      FROM unnest(ARRAY[${Prisma.join([...new Set(scopes)])}]::text[]) AS scope
    ) AS notification
  `;
}

// LISTEN events become visible only after the writer commits. They carry no
// order or notification content; recipients always fetch their scoped inbox.
export async function publishCustomerInbox(tx: Prisma.TransactionClient, ids: Iterable<string>) {
  const recipients = [...new Set(ids)];
  if (!recipients.length) return;
  await tx.$queryRaw`
    SELECT 1 FROM (
      SELECT pg_notify(${channel}, json_build_object('type', 'customer', 'id', recipient)::text)
      FROM unnest(ARRAY[${Prisma.join(recipients)}]::text[]) AS recipient
    ) AS notification
  `;
}

export async function publishCustomerCommerce(tx: Prisma.TransactionClient, id: string, ...scopes: CommerceScope[]) {
  if (!scopes.length) return;
  await tx.$queryRaw`
    SELECT 1 FROM (
      SELECT pg_notify(${channel}, json_build_object('type', 'commerce', 'id', ${id}, 'scope', scope)::text)
      FROM unnest(ARRAY[${Prisma.join([...new Set(scopes)])}]::text[]) AS scope
    ) AS notification
  `;
}

// Group mutations are already committed at these call sites. Publishing a
// signal must not turn a successful write into an error if LISTEN is degraded.
// Clients reconcile authoritative state on reconnect and the existing fallback.
export async function invalidateGroup(db: Pick<Prisma.TransactionClient, '$queryRaw'>, id: string) {
  try {
    await db.$queryRaw`SELECT 1 FROM (SELECT pg_notify(${channel}, ${JSON.stringify({type:'group',id})})) AS notification`;
  } catch {
    new Logger(NotificationEvents.name).warn('Group invalidation unavailable; snapshot fallback remains available.');
  }
}

export async function publishStaffInbox(tx: Prisma.TransactionClient, staffId?: string) {
  const event: Invalidation = staffId ? { type: 'staff', id: staffId } : { type: 'staff-all' };
  await tx.$queryRaw`SELECT 1 FROM (SELECT pg_notify(${channel}, ${JSON.stringify(event)})) AS notification`;
}

@Injectable()
export class NotificationEvents implements OnModuleInit, OnModuleDestroy {
  private readonly events = new Subject<Invalidation>();
  private readonly sseLimiter = new SseConnectionLimiter(5, 500);
  private readonly log = new Logger(NotificationEvents.name);
  private client?: Client;
  private retry?: ReturnType<typeof setTimeout>;
  private retryDelay = 1_000;
  private stopped = false;

  onModuleInit() { void this.listen(); }

  async onModuleDestroy() {
    this.stopped = true;
    clearTimeout(this.retry);
    const c = this.client;
    this.client = undefined;
    this.events.complete();
    if (c) await c.end().catch(() => {});
  }

  private async listen() {
    if (this.stopped || this.client) return;
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) return;
    const client = new Client({ connectionString, connectionTimeoutMillis: 5_000, keepAlive: true });
    this.client = client;
    const disconnected = () => {
      if (this.client !== client) return;
      this.client = undefined;
      void client.end().catch(() => {});
      if (this.stopped) return;
      this.log.warn('Notification listener disconnected; retrying. Inbox polling remains available.');
      this.retry = setTimeout(() => { void this.listen(); }, this.retryDelay);
      this.retry.unref?.();
      this.retryDelay = Math.min(30_000, this.retryDelay * 2);
    };
    client.on('error', disconnected);
    client.on('end', disconnected);
    client.on('notification', msg => {
      if (this.client !== client || msg.channel !== channel || !msg.payload) return;
      try {
        const event = JSON.parse(msg.payload) as Invalidation;
        if (event.type === 'staff-all' ||
          (event.type === 'dashboard' && dashboardScopes.includes(event.scope)) ||
          (event.type === 'commerce' && typeof event.id === 'string' && event.id.length <= 200 && commerceScopes.includes(event.scope)) ||
          ((event.type === 'customer' || event.type === 'staff' || event.type === 'group') && typeof event.id === 'string' && event.id.length <= 200)) {
          this.events.next(event);
        }
      } catch {
        // Unknown payloads cannot drive a refresh.
      }
    });
    try {
      await client.connect();
      // Channel is a fixed identifier, not caller input.
      await client.query('LISTEN dopmart_notification_events');
      if (this.client === client && !this.stopped) {
        this.retryDelay = 1_000;
        // Recover events that committed while the dedicated listener was down.
        this.events.next({ type: 'resync' });
      }
    } catch {
      disconnected();
    }
  }

  groupCheckoutStarted(id: string) {
    // Publish outside the transaction so peers can read the granted advisory
    // lock immediately. Signals carry no state; completion re-reads the DB.
    const client=this.client;
    if(client)void client.query('SELECT pg_notify($1,$2)',[channel,JSON.stringify({type:'group',id})]).catch(()=>{});
  }

  groupChanges(id: string) {
    return this.events.pipe(filter(event => event.type === 'resync' || (event.type === 'group' && event.id === id)), auditTime(30));
  }

  stream(audience: Audience, authorized: () => Promise<boolean>) {
    const ownerKey = `${audience.type}:${audience.id}`;
    if (!this.sseLimiter.acquire(ownerKey)) {
      throw new HttpException('Quá nhiều kết nối thông báo đang mở.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const inbox = audience.inbox !== false;
    const dashboards = audience.type === 'staff' ? audience.dashboard ?? [] : [];
    const initial: Signal[] = [...(inbox ? ['sync' as const] : []),
      ...(dashboards.length ? ['dashboard-resync' as const] : []),
      ...(audience.type === 'customer' ? ['customer-resync' as const] : [])];
    return merge(
      of(...initial),
      ...(inbox ? [this.events.pipe(
        filter(event => event.type === 'resync' ||
          (event.type === 'staff-all' ? audience.type === 'staff'
            : (event.type === 'customer' || event.type === 'staff') &&
              event.type === audience.type && event.id === audience.id)),
        auditTime(30),
        map((): Signal => 'sync'),
      )] : []),
      ...(audience.type === 'customer' ? [
        this.events.pipe(filter(event => event.type === 'resync'), map((): Signal => 'customer-resync')),
        ...commerceScopes.map(scope => this.events.pipe(
          filter(event => event.type === 'commerce' && event.id === audience.id && event.scope === scope),
          auditTime(30), map((): Signal => `customer-${scope}`),
        )),
      ] : []),
      ...(dashboards.length ? [this.events.pipe(
        filter(event => event.type === 'resync'),
        map((): Signal => 'dashboard-resync'),
      )] : []),
      ...dashboards.map(scope => this.events.pipe(
        filter(event => event.type === 'dashboard' && event.scope === scope),
        auditTime(30),
        map((): Signal => `dashboard-${scope}`),
      )),
      interval(15_000).pipe(map((): Signal => 'heartbeat')),
    ).pipe(
      concatMap(async kind => {
        try { return await authorized() ? kind : null; } catch { return null; }
      }),
      takeWhile(kind => kind !== null),
      map(kind => ({ data: { kind } })),
      takeUntil(timer(5 * 60_000)),
      finalize(() => this.sseLimiter.release(ownerKey)),
    );
  }
}
