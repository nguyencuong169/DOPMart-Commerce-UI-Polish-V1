import { Prisma } from '@prisma/client';
import { dopOrderSource, dopOrderItemFilter } from './dop-order-scope';

export type CostAdjustment = {
  orderItemId: string;
  previousCost: string;
  correctedCost: string;
  amount: string;
};
type Movement = { id: string; delta: number; reason: string; createdAt: Date };
type SaleLine = {
  id: string; orderId: string; quantity: number; unitMultiplier: number;
  unitCostAtSale: number | null; createdAt: Date; previousAdjustment: bigint;
};
type SalesImpact = { soldQuantity: number | null; orderCount: number | null; adjustment: string | null; entries: CostAdjustment[]; blockedReason: string | null };

const blocked = (blockedReason: string): SalesImpact => ({
  soldQuantity: null, orderCount: null, adjustment: null, entries: [], blockedReason,
});

/** Reconcile each physical delivery against immutable order lines. Refuse to
 * attribute untraceable movements or sales booked before this receipt. */
export async function receiptSalesImpact(tx: Prisma.TransactionClient, productId: string, receivedAt: Date,
  later: Movement[], reserved: number, nextCost: number, exactBasis: boolean): Promise<SalesImpact> {
  const delivered = new Map<string, number>();
  for (const m of later) {
    if (m.delta >= 0 || !m.reason.startsWith('ORDER_DELIVERED:'))
      return blocked('Có xuất/điều chỉnh kho ngoài giao hàng. Cần đối soát thủ công.');
    const id = m.reason.slice('ORDER_DELIVERED:'.length);
    if (!id || delivered.has(id)) return blocked('Lịch sử xuất kho không xác định duy nhất đơn hàng.');
    delivered.set(id, -m.delta);
  }
  const lines = await tx.$queryRaw<SaleLine[]>`
    SELECT i.id, i."orderId", i.quantity, i."unitMultiplier", i."unitCostAtSale", o."createdAt",
      COALESCE((SELECT SUM(a.amount)::bigint FROM "OrderCostAdjustment" a WHERE a."orderItemId"=i.id),0)::bigint AS "previousAdjustment"
    FROM "OrderItem" i JOIN ${dopOrderSource} o ON o.id=i."orderId"
    WHERE i."productId"=${productId} AND ${dopOrderItemFilter} AND o.status='completed'
      AND (COALESCE(o."completedAt",o."createdAt") >= (${receivedAt}::timestamptz AT TIME ZONE 'UTC')
        ${delivered.size ? Prisma.sql`OR o.id IN (${Prisma.join([...delivered.keys()])})` : Prisma.empty})
    ORDER BY i.id`;
  const quantities = new Map<string, number>();
  const entries: CostAdjustment[] = [];
  let adjustment = 0n;
  for (const line of lines) {
    if (!delivered.has(line.orderId) || +line.createdAt <= +receivedAt || line.unitCostAtSale === null ||
        line.unitCostAtSale < 0 || line.quantity <= 0 || line.unitMultiplier <= 0)
      return blocked('Đơn đã giao thiếu giá vốn, thiếu bút toán xuất kho hoặc được đặt trước phiếu nhập.');
    const baseQuantity = line.quantity * line.unitMultiplier;
    if (!Number.isSafeInteger(baseQuantity)) return blocked('Số lượng bán không hợp lệ.');
    quantities.set(line.orderId, (quantities.get(line.orderId) ?? 0) + baseQuantity);
    const previousCost = BigInt(line.unitCostAtSale) * BigInt(line.quantity) + line.previousAdjustment;
    const correctedCost = BigInt(nextCost) * BigInt(baseQuantity);
    const amount = correctedCost - previousCost;
    if (previousCost < 0n || correctedCost > 9223372036854775807n)
      return blocked('Giá vốn lịch sử vượt giới hạn đối soát.');
    if (amount) entries.push({orderItemId:line.id, previousCost:String(previousCost), correctedCost:String(correctedCost), amount:String(amount)});
    adjustment += amount;
  }
  if ([...delivered].some(([id, qty]) => quantities.get(id) !== qty))
    return blocked('Số lượng xuất kho không khớp đơn hàng đã giao.');
  const blockedReason = reserved > 0
    ? 'Còn hàng giữ cho đơn chưa giao. Hoàn tất hoặc hủy các đơn liên quan trước khi hiệu chỉnh.'
    : !exactBasis && delivered.size ? 'Phiếu cũ thiếu cơ sở giá vốn chính xác để hiệu chỉnh số đã bán.' : null;
  return {soldQuantity:[...quantities.values()].reduce((sum,n)=>sum+n,0),orderCount:quantities.size,
    adjustment:String(adjustment), entries, blockedReason};
}
