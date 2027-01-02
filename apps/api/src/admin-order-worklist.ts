import { dopOrderSource } from './dop-order-scope';
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { groupAllocationFor } from './group-member-allocation';

export const DOP_APP_ORDER_SOURCE = 'dop_app';

const actionableStatuses = ['pending', 'confirmed', 'shipping'] as const;
const statuses = [...actionableStatuses, 'cancelled', 'completed'] as const;
const channel = {
  app: 'DOP App',
  unknown: 'Chưa xác định',
  counter: 'POS Quầy',
  grab: 'GrabFood',
} as const;

export const adminOrderIncludes = {
  items: {
    orderBy: { id: 'asc' },
    include: { product: { select: {
      imagePath: true,
      partnerStoreId: true,
      partnerStore: { select: { id: true, name: true } },
      units: { select: { id: true, name: true, multiplier: true, imagePath: true } },
    } } },
  },
  combos: true,
  sellerOrders:true,
  groupOrder: { select: { id: true, name: true, memberAllocationSnapshot: true, _count: { select: { members: true } } } },
  customer: { select: { name: true, email: true } },
} satisfies Prisma.OrderInclude;
export type AdminOrderRecord = Prisma.OrderGetPayload<{ include: typeof adminOrderIncludes }>;

// Only the checkout-time snapshot can prove a packing list. Never expose the
// raw snapshot (customer IDs, other sellers, prices, or member subtotals).
export function adminGroupPacking(group: AdminOrderRecord['groupOrder'], sellerOrders: AdminOrderRecord['sellerOrders']) {
  if (!group) return null;
  const allocation = groupAllocationFor({ memberAllocationSnapshot: group.memberAllocationSnapshot, members: [] }, null);
  const dopParts = new Set(sellerOrders.filter(p => !p.managedBySeller).map(p => p.id));
  const allocations = allocation.memberAllocations;
  const memberAllocations = allocations?.flatMap(member => {
    const items = member.items
      .filter(item => sellerOrders.length ? dopParts.has(item.sellerOrderId ?? '') : item.sellerOrderId === null)
      .map(item => ({
        productName: item.productName, unitName: item.unitName, quantity: item.quantity,
        ...(item.components?.length ? { components: item.components.map(c => ({
          productName: c.productName, unitName: c.unitName, quantity: c.quantity,
        })) } : {}),
      }));
    return items.length ? [{ customerName: member.customerName, items }] : [];
  }) ?? null;
  return {
    id: group.id, name: group.name, memberCount: allocations?.length ?? group._count.members,
    allocationSource: allocation.allocationSource, memberAllocations,
  };
}

const combiningMarks = Array.from({ length: 0x370 - 0x300 }, (_, i) => String.fromCharCode(0x300 + i)).join('');
const folder = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('vi').replace(/đ/g, 'd').trim();
function finiteDate(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return new Date(NaN);
  const date = new Date(value);
  // JS normalizes dates such as 31 February. Reject them instead of changing the queried day.
  return Number.isFinite(+date) && date.toISOString() === value ? date : new Date(NaN);
}

// In addition to the literal match, allow punctuation/spacing in phone searches
// and equate common Vietnam country/trunk prefixes for complete numbers.
const vietnamPhone = /^(?:0084|84)0?([1-9][0-9]{8,9})$/;
function searchPhone(value: string) {
  if (!/^[0-9+().\s-]+$/.test(value)) return '';
  const digits = value.replace(/[^0-9]/g, '');
  return digits.length >= 6 && digits.length <= 15 ? digits.replace(vietnamPhone, '0$1') : '';
}
function storedPhone(number: Prisma.Sql) {
  return Prisma.sql`regexp_replace(
    regexp_replace(COALESCE(${number}, ''), '[^0-9]', '', 'g'),
    ${vietnamPhone.source}, ${'0\\1'}
  )`;
}

function parse(input: Record<string, unknown>) {
  const scope = input.scope === undefined ? 'period' : input.scope;
  if (scope !== 'period' && scope !== 'backlog') {
    throw new BadRequestException('Phạm vi tra cứu đơn hàng không hợp lệ');
  }
  let period: { from: Date; to: Date } | undefined;
  if (scope === 'period') {
    const from = finiteDate(input.from);
    const to = finiteDate(input.to);
    if (!(+to > +from && +to - +from <= 32 * 86_400_000)) {
      throw new BadRequestException('Kỳ tra cứu đơn hàng không hợp lệ');
    }
    period = { from, to };
  } else if (input.from !== undefined || input.to !== undefined) {
    throw new BadRequestException('Đơn cần xử lý không giới hạn theo kỳ tra cứu');
  }
  // Only the dashboard opts into status priority. Existing backlog consumers stay chronological.
  const sort = input.sort ?? 'time';
  if (sort !== 'time' && (sort !== 'priority' || scope !== 'backlog')) {
    throw new BadRequestException('Thứ tự xử lý đơn hàng không hợp lệ');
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
  return { period, sort, status, channelKey, q: folder(q), phone: searchPhone(q), page: Number(pageRaw) };
}

/** Explicit checkout source takes priority; use a known group link only for legacy rows. */
const appChannel = Prisma.sql`(o."sourceChannel" IS NOT DISTINCT FROM ${DOP_APP_ORDER_SOURCE}
  OR (o."sourceChannel" IS NULL AND EXISTS (SELECT 1 FROM "GroupOrder" g WHERE g."orderId" = o.id)))`;
const channelLabel = Prisma.sql`CASE WHEN ${appChannel} THEN 'DOP App' ELSE 'Chưa xác định' END`;
const statusLabel = Prisma.sql`CASE o.status WHEN 'pending' THEN 'Chờ duyệt' WHEN 'confirmed' THEN 'Đã xác nhận'
  WHEN 'shipping' THEN 'Đang giao' WHEN 'cancelled' THEN 'Đã hủy' WHEN 'completed' THEN 'Đã giao' ELSE o.status END`;

export async function loadAdminOrderWorklist(tx: Prisma.TransactionClient, input: Record<string, unknown>) {
  const { period, sort, status, channelKey, q, phone, page: requestedPage } = parse(input);
  const now = new Date();
  const channelScope = channelKey === 'all' ? Prisma.empty
    : channelKey === 'app' ? Prisma.sql`AND ${appChannel}`
    : channelKey === 'unknown' ? Prisma.sql`AND NOT ${appChannel}`
    // Orders have no persisted counter or GrabFood attribution yet.
    : Prisma.sql`AND FALSE`;

  const orderTable = q
    ? Prisma.sql`${dopOrderSource} o JOIN "Customer" buyer ON buyer.id = o."customerId"`
    : Prisma.sql`${dopOrderSource} o`;
  const phoneMatch = phone ? Prisma.sql`OR strpos(${storedPhone(Prisma.sql`o.phone`)}, ${phone}) > 0
    OR strpos(${storedPhone(Prisma.sql`buyer.phone`)}, ${phone}) > 0` : Prisma.empty;
  const keywordScope = q ? Prisma.sql`AND (strpos(
    translate(lower(normalize(concat_ws(' ',
      btrim(o.id), btrim(o.recipient), btrim(o.phone), btrim(o.address), ${channelLabel},
      btrim(buyer.name), btrim(buyer.email), btrim(buyer.phone),
      COALESCE(btrim(o."promotionCode"), ''), ${statusLabel},
      (SELECT string_agg(oi."productId" || ' ' || COALESCE(NULLIF(btrim(oi."productNameAtSale"), ''), oi."productId"), ' ' ORDER BY oi.id)
        FROM "OrderItem" oi WHERE oi."orderId" = o.id AND NOT EXISTS (SELECT 1 FROM "SellerOrder" sp WHERE sp.id=oi."sellerOrderId" AND sp."managedBySeller")),
      (SELECT string_agg(btrim(oc.name), ' ' ORDER BY oc."comboId") FROM "OrderCombo" oc WHERE oc."orderId" = o.id)
    ), NFD)), ${'đĐ' + combiningMarks}, 'dd'), ${q}
  ) > 0 ${phoneMatch})` : Prisma.empty;
  // Prisma stores this column as a UTC timestamp without time zone.
  const baseScope = Prisma.sql`o."createdAt" <= (${now}::timestamptz AT TIME ZONE 'UTC')
    ${channelScope} ${keywordScope}`;
  const backlogScope = Prisma.sql`${baseScope} AND o.status IN (${Prisma.join(actionableStatuses)})`;
  const scope = period ? Prisma.sql`${baseScope}
    AND o."createdAt" >= (${period.from}::timestamptz AT TIME ZONE 'UTC')
    AND o."createdAt" < (${period.to}::timestamptz AT TIME ZONE 'UTC')` : backlogScope;

  const groups = await tx.$queryRaw<{ status: string; count: bigint; sum: bigint | null }[]>`
    SELECT o.status, count(*) AS count, sum(o.total) AS sum
    FROM ${orderTable} WHERE ${scope}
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
  // Across all dates, but honors the same search/channel; the selected status
  // remains a row filter, so the preview still describes the whole queue.
  const backlogCount = period
    ? Number((await tx.$queryRaw<{ count: bigint }[]>`
        SELECT count(*) AS count FROM ${orderTable} WHERE ${backlogScope}
      `)[0].count)
    : scopeTotal;
  const pageSize = 20;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, requestedPage);
  const statusScope = status === 'all' ? Prisma.empty : Prisma.sql`AND o.status = ${status}`;
  // Operate on the oldest unresolved orders first; keep date history newest first.
  const sqlDirection = period ? Prisma.sql`DESC` : Prisma.sql`ASC`;
  const priority = sort === 'priority'
    ? Prisma.sql`CASE o.status WHEN 'pending' THEN 0 WHEN 'confirmed' THEN 1 ELSE 2 END,`
    : Prisma.empty;
  const ids = total === 0 ? [] : await tx.$queryRaw<{ id: string }[]>`
    SELECT o.id FROM ${orderTable} WHERE ${scope} ${statusScope}
    ORDER BY ${priority} o."createdAt" ${sqlDirection}, o.id ${sqlDirection} LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
  `;
  const records = ids.length ? await tx.order.findMany({
    where: { id: { in: ids.map(x => x.id) } },
    include: adminOrderIncludes,
  }) : [];
  const byId = new Map(records.map(row => [row.id, row]));
  const rows = ids.flatMap(({ id }) => { const row = byId.get(id); return row ? [row] : []; });
  return { rows, counts, scopeTotal, total, page, pageSize, totalPages, filteredTotal: sum.toString(), backlogCount };
}
