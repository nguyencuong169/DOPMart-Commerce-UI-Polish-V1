export type PendingStockAdjustment = {
  productId: string;
  operationId: string;
  delta: number;
  reason: string;
  expected: { quantity: number; reservedQuantity: number };
};

export function adjustmentOperationId(): string {
  // getRandomValues also works on the local HTTP Admin used at the warehouse.
  return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, '0')).join('');
}

export function readPendingStockAdjustment(value: string | null): PendingStockAdjustment | null {
  try {
    const item = JSON.parse(value ?? 'null') as Partial<PendingStockAdjustment> | null;
    if (!item || typeof item.productId !== 'string' || !item.productId ||
      typeof item.operationId !== 'string' || !/^[a-f0-9]{32}$/.test(item.operationId) ||
      typeof item.delta !== 'number' || !Number.isSafeInteger(item.delta) || !item.delta || Math.abs(item.delta) > 1_000_000 ||
      typeof item.reason !== 'string' || !item.reason.trim() || item.reason.length > 500 ||
      !item.expected || !Number.isSafeInteger(item.expected.quantity) || item.expected.quantity < 0 ||
      !Number.isSafeInteger(item.expected.reservedQuantity) || item.expected.reservedQuantity < 0) return null;
    return item as PendingStockAdjustment;
  } catch {
    return null;
  }
}
