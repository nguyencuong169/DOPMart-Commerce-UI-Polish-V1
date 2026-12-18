import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

const statuses = ['pending', 'confirmed', 'shipping', 'cancelled', 'completed'] as const;
const channel = {
  app: 'DOP App',
  unknown: 'Chưa xác định',
  counter: 'POS Quầy',
  grab: 'GrabFood',
} as const;

export const adminOrderIncludes = {
  items: true,
  combos: true,
  groupOrder: { select: { id: true } },
  customer: { select: { name: true, email: true } },
} satisfies Prisma.OrderInclude;
export type AdminOrderRecord = Prisma.OrderGetPayload<{ include: typeof adminOrderIncludes }>;

const combiningMarks = Array.from({ length: 0x370 - 0x300 }, (_, i) => String.fromCharCode(0x300 + i)).join('');
const folder = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('vi').replace(/đ/g, 'd').trim();
const finiteDate = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) ? new Date(value) : new Date(NaN);

function parse(input: Record<string, unknown>) {
  const from = finiteDate(input.from);
  const to = finiteDate(input.to);
  if (!(+to > +from && +to - +from <= 32 * 86_400_000)) {
    throw new BadRequestException('Kỳ tra cứu đơn hàng không hợp lệ');
  }
  const status = input.status ?? 'all';
  if (typeof status !== 'string' || (status !== 'all' && !statuses.some(s => s === status))) {
    throw new BadRequestException('Trạng thái đơn không hợp lệ');
  }
  const channelKey = input.channel ?? 'all';
  if (typeof channelKey !== 'string' || (channelKey !== 'all' && !Object.hasOwn(channel, channelKey))) {
    throw new BadRequestException('Kênh bán không hợp lệ');
  }
  const q = input.q ?? '';
  if (typeof q !== 'string' || q.length > 200) throw new BadRequestException('Từ khóa quá dài');
  const pageRaw = input.page ?? '1';
  if (typeof pageRaw !== 'string' || !/^\d{1,7}$/.test(pageRaw) || Number(pageRaw) < 1) {
    throw new BadRequestException('Trang đơn hàng không hợp lệ');
  }
  return { from, to, status, channelKey, q: folder(q), page: Number(pageRaw) };
}

/** Source of channel attribution: only orders linked to a group room are currently marked DOP App. */
const linkedGroup = Prisma.sql`EXISTS (SELECT 1 FROM "GroupOrder" g WHERE g."orderId" = o.id)`;
const channelLabel = Prisma.sql`CASE WHEN ${linkedGroup} THEN 'DOP App' ELSE 'Chưa xác định' END`;
const statusLabel = Prisma.sql`CASE o.status WHEN 'pending' THEN 'Chờ duyệt' WHEN 'confirmed' THEN 'Đã xác nhận'
  WHEN 'shipping' THEN 'Đang giao' WHEN 'cancelled' THEN 'Đã hủy' WHEN 'completed' THEN 'Đã giao' ELSE o.status END`;

export async function loadAdminOrderWorklist(tx: Prisma.TransactionClient, input: Record<string, unknown>) {
  const { from, to, status, channelKey, q, page: requestedPage } = parse(input);
  const channelScope = channelKey === 'all' ? Prisma.empty
    : channelKey === 'app' ? Prisma.sql`AND ${linkedGroup}`
    : channelKey === 'unknown' ? Prisma.sql`AND NOT ${linkedGroup}`
    // Orders have no persisted counter or GrabFood attribution yet.
    : Prisma.sql`AND FALSE`;

  const keywordScope = q ? Prisma.sql`AND strpos(
    translate(lower(normalize(concat_ws(' ',
      btrim(o.id), btrim(o.recipient), btrim(o.phone), btrim(o.address), ${channelLabel},
      COALESCE(btrim(o."promotionCode"), ''), ${statusLabel},
      (SELECT string_agg(oi."productId" || ' ' || COALESCE(NULLIF(btrim(oi."productNameAtSale"), ''), oi."productId"), ' ' ORDER BY oi.id)
        FROM "OrderItem" oi WHERE oi."orderId" = o.id),
      (SELECT string_agg(btrim(oc.name), ' ' ORDER BY oc."comboId") FROM "OrderCombo" oc WHERE oc."orderId" = o.id)
    ), NFD)), ${'đ' + combiningMarks}, 'd'), ${q}
  ) > 0` : Prisma.empty;
  // Prisma stores this column as a UTC timestamp without time zone.
  const scope = Prisma.sql`o."createdAt" >= (${from}::timestamptz AT TIME ZONE 'UTC')
    AND o."createdAt" < (${to}::timestamptz AT TIME ZONE 'UTC')
    AND o."createdAt" <= (${new Date()}::timestamptz AT TIME ZONE 'UTC')
    ${channelScope} ${keywordScope}`;

  const groups = await tx.$queryRaw<{ status: string; count: bigint; sum: bigint | null }[]>`
    SELECT o.status, count(*) AS count, sum(o.total) AS sum
    FROM "Order" o WHERE ${scope}
    GROUP BY o.status
  `;
  const counts: Record<string, number> = Object.fromEntries(statuses.map(s => [s, 0]));
  let scopeTotal = 0;
  let total = 0;
  let sum = 0n;
  for (const group of groups) {
    if (Object.hasOwn(counts, group.status)) counts[group.status] = Number(group.count);
    scopeTotal += Number(group.count);
    if (status === 'all' || group.status === status) {
      total += Number(group.count);
      if (group.status !== 'cancelled') sum += group.sum ?? 0n;
    }
  }
  const pageSize = 20;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, requestedPage);
  const statusScope = status === 'all' ? Prisma.empty : Prisma.sql`AND o.status = ${status}`;
  const ids = total === 0 ? [] : await tx.$queryRaw<{ id: string }[]>`
    SELECT o.id FROM "Order" o WHERE ${scope} ${statusScope}
    ORDER BY o."createdAt" DESC, o.id DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
  `;
  const rows = ids.length ? await tx.order.findMany({
    where: { id: { in: ids.map(x => x.id) } },
    include: adminOrderIncludes,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  }) : [];
  return { rows, counts, scopeTotal, total, page, pageSize, totalPages, filteredTotal: sum.toString() };
}
