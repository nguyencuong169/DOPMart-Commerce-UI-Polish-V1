import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Client } from 'pg';
import { Subject, auditTime, concatMap, filter, interval, map, merge, of, takeUntil, takeWhile, timer } from 'rxjs';
import { Prisma } from '@prisma/client';

const channel = 'dopmart_notification_events';
type Audience = { type: 'customer' | 'staff'; id: string };
type Invalidation = Audience | { type: 'staff-all' } | { type: 'resync' };
type Signal = 'sync' | 'heartbeat';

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

export async function publishStaffInbox(tx: Prisma.TransactionClient, staffId?: string) {
  const event: Invalidation = staffId ? { type: 'staff', id: staffId } : { type: 'staff-all' };
  await tx.$queryRaw`SELECT 1 FROM (SELECT pg_notify(${channel}, ${JSON.stringify(event)})) AS notification`;
}

@Injectable()
export class NotificationEvents implements OnModuleInit, OnModuleDestroy {
  private readonly events = new Subject<Invalidation>();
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
          ((event.type === 'customer' || event.type === 'staff') && typeof event.id === 'string' && event.id.length <= 200)) {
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

  stream(audience: Audience, authorized: () => Promise<boolean>) {
    return merge(
      of<Signal>('sync'),
      this.events.pipe(
        filter(event => event.type === 'resync' ||
          (event.type === 'staff-all' ? audience.type === 'staff' : event.type === audience.type && event.id === audience.id)),
        auditTime(30),
        map((): Signal => 'sync'),
      ),
      interval(15_000).pipe(map((): Signal => 'heartbeat')),
    ).pipe(
      concatMap(async kind => {
        try { return await authorized() ? kind : null; } catch { return null; }
      }),
      takeWhile(kind => kind !== null),
      map(kind => ({ data: { kind } })),
      takeUntil(timer(5 * 60_000)),
    );
  }
}
