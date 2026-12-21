import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

const DAY = 86_400_000;
const VIETNAM = 7 * 3_600_000;

export const PARTNER_REVENUE_PERIODS = ['today', 'week', 'month'] as const;
export type PartnerRevenuePeriod = (typeof PARTNER_REVENUE_PERIODS)[number];

export function partnerRevenueRange(period: PartnerRevenuePeriod, now = new Date()) {
  const vnDate = new Date(+now + VIETNAM).toISOString().slice(0, 10);
  const startToday = +new Date(`${vnDate}T00:00:00+07:00`);
  const from = new Date(
    period === 'month' ? `${vnDate.slice(0, 7)}-01T00:00:00+07:00` :
      period === 'week' ? startToday - 6 * DAY : startToday,
  );
  return { from, to: new Date(startToday + DAY) };
}

export function partnerRevenueNet(subtotal: number | null, discount: number | null) {
  return (subtotal ?? 0) - (discount ?? 0);
}

export function requirePartnerPeriod(value: unknown): PartnerRevenuePeriod {
  const period = value ?? 'today';
  if (!PARTNER_REVENUE_PERIODS.some(candidate => candidate === period)) {
    throw new BadRequestException('Kỳ thống kê không hợp lệ.');
  }
  return period as PartnerRevenuePeriod;
}

export function requirePartnerReportPage(page: unknown) {
  if (page === undefined) return 1;
  if (typeof page !== 'string' || !/^[1-9][0-9]{0,5}$/.test(page)) {
    throw new BadRequestException('Trang thống kê không hợp lệ.');
  }
  return Number(page);
}

function amountAsNumber(value: bigint | null) {
  const n = Number(value ?? 0n);
  if (!Number.isSafeInteger(n)) throw new Error('Partner report value exceeds safe integer range');
  return n;
}

function deliveredItemScope(from: Date, to: Date, now: Date, partnerStoreId?: string) {
  return Prisma.sql`
    FROM "SellerOrder" s
    JOIN "OrderItem" i ON i."sellerOrderId" = s.id
    WHERE s."managedBySeller" AND s."partnerStoreId" IS NOT NULL
      AND s.status = 'completed' AND s."completedAt" >= ${from}
      AND s."completedAt" < ${to} AND s."completedAt" <= ${now}
      ${partnerStoreId !== undefined ? Prisma.sql`AND s."partnerStoreId" = ${partnerStoreId}` : Prisma.empty}
  `;
}

export async function partnerDeliveredVolumes(tx: Prisma.TransactionClient, from: Date, to: Date, now: Date, partnerStoreId?: string) {
  const rows = await tx.$queryRaw<{ partnerStoreId: string; baseUnits: bigint }[]>(Prisma.sql`
    SELECT s."partnerStoreId", SUM(i.quantity::bigint * i."unitMultiplier")::bigint AS "baseUnits"
    ${deliveredItemScope(from, to, now, partnerStoreId)}
    GROUP BY s."partnerStoreId"
  `);
  return new Map(rows.map(row => [row.partnerStoreId, amountAsNumber(row.baseUnits)]));
}

export async function partnerDeliveredProducts(tx: Prisma.TransactionClient, partnerStoreId: string, from: Date, to: Date, now: Date, page: number) {
  const take = 20;
  const scope = deliveredItemScope(from, to, now, partnerStoreId);
  const grouped = await tx.$queryRaw<{ productId: string; total: bigint; baseUnits: bigint }[]>(Prisma.sql`
    SELECT i."productId", SUM(i.quantity::bigint * i."unitMultiplier")::bigint AS "baseUnits",
      COUNT(*) OVER() AS total
    ${scope}
    GROUP BY i."productId"
    ORDER BY "baseUnits" DESC, i."productId" ASC
    LIMIT ${take} OFFSET ${(page - 1) * take}
  `);
  const rows = grouped.length ? await tx.$queryRaw<{
    productId: string; name: string | null; unitName: string | null; multiplier: number; quantity: bigint;
  }[]>(Prisma.sql`
    SELECT i."productId", MAX(NULLIF(i."productNameAtSale", '')) AS name,
      i."unitName", i."unitMultiplier" AS multiplier, SUM(i.quantity::bigint)::bigint AS quantity
    ${scope}
      AND i."productId" IN (${Prisma.join(grouped.map(row => row.productId))})
    GROUP BY i."productId", i."unitName", i."unitMultiplier"
    ORDER BY i."unitMultiplier", i."unitName"
  `) : [];
  const total = grouped[0]?.total ?? (page > 1
    ? (await tx.$queryRaw<{ total: bigint }[]>(Prisma.sql`SELECT COUNT(DISTINCT i."productId") AS total ${scope}`))[0].total
    : 0n);
  const byProduct = new Map<string, typeof rows>();
  for (const row of rows) {
    const group = byProduct.get(row.productId) ?? [];
    group.push(row);
    byProduct.set(row.productId, group);
  }
  return {
    page, pageSize: take, totalProducts: amountAsNumber(total),
    products: grouped.map(row => {
      const units = byProduct.get(row.productId) ?? [];
      return {
        productId: row.productId, name: units.find(unit => unit.name)?.name ?? row.productId,
        baseUnits: amountAsNumber(row.baseUnits),
        units: units.map(unit => ({ name: unit.unitName, multiplier: unit.multiplier, quantity: amountAsNumber(unit.quantity) })),
      };
    }),
  };
}
