import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

const pageSize = 20;
const marks = Array.from({ length: 0x70 }, (_, i) => String.fromCharCode(0x300 + i)).join('');
export const stockReceiptItems = {
  items: { include: { product: { select: { id: true, name: true, unit: true } } } },
} satisfies Prisma.StockReceiptInclude;

function parseDate(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    throw new BadRequestException('Kỳ tra cứu phiếu nhập không hợp lệ');
  }
  const date = new Date(value);
  if (!Number.isFinite(+date) || date.toISOString() !== value) throw new BadRequestException('Kỳ tra cứu phiếu nhập không hợp lệ');
  return date;
}

export async function loadStockReceiptWorklist(tx: Prisma.TransactionClient, query: Record<string, unknown>) {
  const { q = '', page = '1', from, to } = query;
  if (typeof q !== 'string' || q.length > 200) throw new BadRequestException('Từ khóa tra cứu phiếu nhập không hợp lệ');
  if (typeof page !== 'string' || !/^\d{1,7}$/.test(page) || Number(page) < 1) {
    throw new BadRequestException('Trang phiếu nhập không hợp lệ');
  }
  let period = Prisma.empty;
  if (from !== undefined || to !== undefined) {
    const start = parseDate(from), end = parseDate(to);
    if (+end <= +start || +end - +start > 32 * 86_400_000) throw new BadRequestException('Kỳ tra cứu phiếu nhập không hợp lệ');
    period = Prisma.sql`AND r."createdAt" >= (${start}::timestamptz AT TIME ZONE 'UTC')
      AND r."createdAt" < (${end}::timestamptz AT TIME ZONE 'UTC')
      AND r."createdAt" <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')`;
  }
  const search = q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('vi').replace(/đ/g, 'd').trim();
  const dateLocal = Prisma.sql`(r."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh')`;
  const keyword = search ? Prisma.sql`AND strpos(translate(lower(normalize(concat_ws(' ',
    r.id, r.reference, r."supplierName", r.notes, r.status,
    CASE r.status WHEN 'DRAFT' THEN 'Nháp' WHEN 'CONFIRMED' THEN 'Đã ghi kho Đã xác nhận' ELSE '' END,
    to_char(${dateLocal}, 'HH24:MI DD/MM/YYYY'), to_char(${dateLocal}, 'HH24:MI DD/MM/YY'),
    (SELECT string_agg(i."productId" || ' ' || p.name, ' ' ORDER BY i.id)
     FROM "StockReceiptItem" i JOIN "Product" p ON p.id=i."productId" WHERE i."receiptId"=r.id)
  ), NFD)), ${'đĐ' + marks}, 'dd'), ${search}) > 0` : Prisma.empty;
  const where = Prisma.sql`WHERE TRUE ${period} ${keyword}`;
  const [{total}] = await tx.$queryRaw<{total:bigint}[]>`SELECT count(*) AS total FROM "StockReceipt" r ${where}`;
  const count = Number(total);
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const effectivePage = Math.min(Number(page), totalPages);
  const ids = count === 0 ? [] : await tx.$queryRaw<{id:string}[]>`
    SELECT r.id FROM "StockReceipt" r ${where} ORDER BY r."createdAt" DESC, r.id DESC
    LIMIT ${pageSize} OFFSET ${(effectivePage-1)*pageSize}
  `;
  const receipts = ids.length ? await tx.stockReceipt.findMany({
    where: { id: { in: ids.map(x => x.id) } }, include: stockReceiptItems,
  }) : [];
  const byId = new Map(receipts.map(receipt => [receipt.id, receipt]));
  const rows = ids.flatMap(({id}) => { const receipt = byId.get(id); return receipt ? [receipt] : []; });
  return {rows,total:count,page:effectivePage,pageSize,totalPages};
}
