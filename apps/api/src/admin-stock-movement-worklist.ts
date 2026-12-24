import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

const limit = 20;
const marks = Array.from({ length: 0x70 }, (_, i) => String.fromCharCode(0x300 + i)).join('');
type Movement = {id:string; productId:string; delta:number; reason:string; staffId:string|null; createdAt:Date};
function date(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    throw new BadRequestException('Kỳ tra cứu kho không hợp lệ');
  }
  const timestamp = new Date(value);
  if (!Number.isFinite(+timestamp) || timestamp.toISOString() !== value) throw new BadRequestException('Kỳ tra cứu kho không hợp lệ');
  return timestamp;
}

export async function loadStockMovementWorklist(tx: Prisma.TransactionClient, query: Record<string, unknown>) {
  const {q = '', page = '1', from, to} = query;
  if (typeof q !== 'string' || q.length > 200) throw new BadRequestException('Từ khóa tra cứu kho không hợp lệ');
  if (typeof page !== 'string' || !/^\d{1,7}$/.test(page) || Number(page) === 0) throw new BadRequestException('Trang lịch sử kho không hợp lệ');
  const requestPage = Number(page);
  let period = Prisma.empty;
  if (from !== undefined || to !== undefined) {
    const start = date(from), end = date(to);
    if (+end <= +start || +end - +start > 32 * 86_400_000) throw new BadRequestException('Kỳ tra cứu kho không hợp lệ');
    period = Prisma.sql`AND m."createdAt" >= (${start}::timestamptz AT TIME ZONE 'UTC')
      AND m."createdAt" < (${end}::timestamptz AT TIME ZONE 'UTC')
      AND m."createdAt" <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')`;
  }
  const search = q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('vi').replace(/đ/g, 'd').trim();
  const localDate = Prisma.sql`(m."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh')`;
  const sources = search ? Prisma.sql`"StockMovement" m JOIN "Product" p ON p.id=m."productId"
    LEFT JOIN "Staff" staff ON staff.id=m."staffId"` : Prisma.sql`"StockMovement" m`;
  const keyword = search ? Prisma.sql`AND strpos(translate(lower(normalize(concat_ws(' ',
    m.id, m."productId", p.name, m.reason, m."staffId", staff.name, m.delta::text,
    to_char(${localDate}, 'HH24:MI DD/MM/YYYY'), to_char(${localDate}, 'DD/MM/YYYY HH24:MI')
  ), NFD)), ${'đĐ' + marks}, 'dd'), ${search}) > 0` : Prisma.empty;
  const where = Prisma.sql`WHERE NOT EXISTS (
    SELECT 1 FROM "Product" item JOIN "PartnerStore" seller ON seller.id=item."partnerStoreId"
    WHERE item.id=m."productId" AND seller."ownerCustomerId" IS NOT NULL
  ) ${period} ${keyword}`;
  const [{total}] = await tx.$queryRaw<{total:bigint}[]>`SELECT count(*) AS total FROM ${sources} ${where}`;
  const count = Number(total);
  const totalPages = Math.max(1, Math.ceil(count / limit));
  const effectivePage = Math.min(requestPage, totalPages);
  const rows = count === 0 ? [] : await tx.$queryRaw<Movement[]>`
    SELECT m.id, m."productId", m.delta, m.reason, m."staffId", m."createdAt"
    FROM ${sources} ${where}
    ORDER BY m."createdAt" DESC, m.id DESC LIMIT ${limit} OFFSET ${(effectivePage - 1) * limit}
  `;
  return {rows,total:count,page:effectivePage,pageSize:limit,totalPages};
}
