import type { Prisma } from '@prisma/client';
import { createHash } from 'node:crypto';

type Query = Pick<Prisma.TransactionClient, '$queryRaw'>;
// Domain separated 64-bit key for PostgreSQL's bigint advisory-lock namespace.
// Transaction locks release on commit, rollback, timeout and worker loss.
function key(id: string) {
  return createHash('sha256').update('dopmart:group-checkout:v1:' + id).digest().readBigInt64BE(0);
}
export async function tryGroupCheckoutLock(tx: Query, id: string, checkout: boolean) {
  const value = key(id);
  const [row] = checkout
    ? await tx.$queryRaw<{ acquired: boolean }[]>`SELECT pg_try_advisory_xact_lock(${value}::bigint) AS acquired`
    : await tx.$queryRaw<{ acquired: boolean }[]>`SELECT pg_try_advisory_xact_lock_shared(${value}::bigint) AS acquired`;
  return row.acquired;
}
export async function groupCheckoutInProgress(db: Query, id: string) {
  const value = key(id);
  const [row] = await db.$queryRaw<{ active: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM pg_locks WHERE locktype='advisory' AND granted
        AND database=(SELECT oid FROM pg_database WHERE datname=current_database())
        AND objsubid=1 AND mode='ExclusiveLock'
        AND classid=((${value}::bigint >> 32) & 4294967295::bigint)::oid
        AND objid=(${value}::bigint & 4294967295::bigint)::oid
    ) AS active
  `;
  return row.active;
}
