import { GUEST_CUSTOMER_PREFIX } from './guest-checkout';
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { dopOrderSource } from './dop-order-scope';

const PAGE_SIZE = 20;
const THRESHOLD_VIP = 10;
const THRESHOLD_REGULAR = 3;
const tiers = ['all', 'vip', 'reg', 'under3'] as const;
const marks = Array.from({ length: 0x70 }, (_, index) => String.fromCharCode(0x300 + index)).join('');
const vnCountryCode = /^(?:0084|84)0?([1-9][0-9]{8,9})$/;

type Tier = Exclude<typeof tiers[number], 'all'>;
type CustomerRow = {
  id: string; name: string; email: string; phone: string | null;
  orderCount: number; completedCount: number; tier: Tier;
};
type Worklist = {
  summary: { registered: number; regularOrVip: number; orderCount: number; completedCount: number; topCustomer: string | null };
  tierCounts: Record<typeof tiers[number], number>;
  total: number; totalOrders: number; page: number; pageSize: number; totalPages: number; rows: CustomerRow[];
};

export function parseAdminCustomerQuery(input: Record<string, unknown>) {
  const { q = '', tier = 'all', page: rawPage = '1' } = input;
  if (typeof q !== 'string' || q.length > 200) throw new BadRequestException('Từ khóa tra cứu khách không hợp lệ');
  if (typeof tier !== 'string' || !tiers.some(value => value === tier)) {
    throw new BadRequestException('Hạng khách hàng không hợp lệ');
  }
  if (typeof rawPage !== 'string' || !/^\d{1,7}$/.test(rawPage) || Number(rawPage) < 1) {
    throw new BadRequestException('Trang danh sách khách hàng không hợp lệ');
  }
  const digits = q.replace(/[^0-9]/g, '');
  const phone = /^[0-9+().\s-]+$/.test(q) && digits.length >= 6 && digits.length <= 15
    ? digits.replace(vnCountryCode, '0$1') : '';
  const search = q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('vi').replace(/đ/g, 'd').trim();
  return { search, phone, tier, page: Number(rawPage) };
}

export async function loadAdminCustomerWorklist(db: Prisma.TransactionClient, input: Record<string, unknown>) {
  const { search, phone, tier, page } = parseAdminCustomerQuery(input);
  const phoneMatch = phone ? Prisma.sql`OR strpos(
    regexp_replace(regexp_replace(COALESCE(c.phone, ''), '[^0-9]', '', 'g'), ${vnCountryCode.source}, ${'0\\1'}),
    ${phone}
  ) > 0` : Prisma.empty;
  const keyword = search ? Prisma.sql`WHERE (
    strpos(translate(lower(normalize(concat_ws(' ', c.id, c.name, c.email, c.phone,
      CASE c.tier WHEN 'vip' THEN 'VIP' WHEN 'reg' THEN 'Thân thiết' ELSE '0–2 đơn đã giao' END
    ), NFD)), ${'đĐ' + marks}, 'dd'), ${search}) > 0 ${phoneMatch}
  )` : Prisma.empty;
  const tierFilter = tier === 'all' ? Prisma.empty : Prisma.sql`WHERE s.tier = ${tier}`;

  // One SELECT keeps overall KPIs, search facets, pagination and tiers in the same snapshot.
  // Only the requested page and DOP-fulfilled history leave PostgreSQL.
  const [result] = await db.$queryRaw<Worklist[]>`
    WITH order_counts AS (
      SELECT "customerId", count(*) AS total, count(*) FILTER (WHERE status = 'completed') AS completed
      FROM ${dopOrderSource} scoped_orders
      GROUP BY "customerId"
    ), customers AS (
      SELECT c.id, c.name, c.email, c.phone,
        COALESCE(o.total, 0) AS "orderCount", COALESCE(o.completed, 0) AS "completedCount",
        CASE WHEN o.completed >= ${THRESHOLD_VIP} THEN 'vip'
             WHEN o.completed >= ${THRESHOLD_REGULAR} THEN 'reg' ELSE 'under3' END AS tier
      FROM "Customer" c
      LEFT JOIN order_counts o ON o."customerId" = c.id
      WHERE NOT starts_with(c.id, ${GUEST_CUSTOMER_PREFIX})
    ), search_scope AS (
      SELECT * FROM customers c ${keyword}
    ), filtered AS (
      SELECT * FROM search_scope s ${tierFilter}
    ), totals AS (
      SELECT count(*) AS total, COALESCE(sum("orderCount"), 0) AS "totalOrders" FROM filtered
    ), limits AS (
      SELECT *, GREATEST(1, (total + ${PAGE_SIZE} - 1) / ${PAGE_SIZE}) AS "totalPages" FROM totals
    ), paging AS (
      SELECT *, LEAST(${page}, "totalPages") AS page FROM limits
    ), page_rows AS (
      SELECT * FROM filtered ORDER BY id
      LIMIT ${PAGE_SIZE} OFFSET (SELECT (page - 1) * ${PAGE_SIZE} FROM paging)
    )
    SELECT (SELECT jsonb_build_object(
      'registered', count(*), 'regularOrVip', count(*) FILTER (WHERE tier IN ('reg','vip')),
      'orderCount', COALESCE(sum("orderCount"), 0), 'completedCount', COALESCE(sum("completedCount"), 0),
      'topCustomer', (SELECT name FROM customers WHERE "completedCount" > 0 ORDER BY "completedCount" DESC, id LIMIT 1)
    ) FROM customers) AS summary,
    (SELECT jsonb_build_object('all', count(*), 'vip', count(*) FILTER (WHERE tier = 'vip'),
      'reg', count(*) FILTER (WHERE tier = 'reg'), 'under3', count(*) FILTER (WHERE tier = 'under3')
    ) FROM search_scope) AS "tierCounts",
    p.total::integer, p."totalOrders"::double precision, p.page::integer, ${PAGE_SIZE}::integer AS "pageSize",
    p."totalPages"::integer, COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM page_rows r), '[]'::jsonb) AS rows
    FROM paging p
  `;
  return result;
}
