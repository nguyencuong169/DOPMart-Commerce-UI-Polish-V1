import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { digest } from './security';

const PREFIX = 'PRODUCT_XLSX_ROW:';

export type ProductImportIntent = { fileHash: string; row: number };

export function productImportReceipt(intent: ProductImportIntent, operation: unknown) {
  return {
    id: `product-xlsx:${intent.fileHash}:${intent.row}`,
    fingerprint: digest(JSON.stringify(operation)),
  };
}

type Receipt = ReturnType<typeof productImportReceipt>;

export async function lockProductImportReceipt(tx: Prisma.TransactionClient, receipt: Receipt) {
  // Serialize only duplicate attempts for a row. This namespace is separate
  // from the global sequential SKU allocator used below the import lock.
  await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(742020, hashtext(${receipt.id}))`;
  const saved = await tx.auditLog.findUnique({where:{id:receipt.id},select:{action:true}});
  if (!saved) return null;
  const prefix = PREFIX + receipt.fingerprint + ':';
  if (!saved.action.startsWith(prefix) || saved.action.length === prefix.length) {
    throw new ConflictException('Dòng này đã được lưu với dữ liệu khác. Không ghi đè kết quả nhập trước.');
  }
  return {id:saved.action.slice(prefix.length), replayed:true};
}

export async function saveProductImportReceipt(
  tx: Prisma.TransactionClient, receipt: Receipt, staffId: string, productId: string,
) {
  // Keep the row receipt in the same transaction as the product, stock and
  // ordinary audit event. No receipt survives a rollback.
  await tx.auditLog.create({data:{
    id:receipt.id, staffId, action:PREFIX + receipt.fingerprint + ':' + productId,
  }});
  return {id:productId, replayed:false};
}
