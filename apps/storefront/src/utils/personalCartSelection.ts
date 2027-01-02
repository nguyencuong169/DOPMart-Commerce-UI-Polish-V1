import type { CartItem } from '../types';

// Checkout selection is a tab-local decision, not a server cart mutation.
// Store only explicit exclusions, scoped to the verified account and exact unit.
const prefix = 'dopmart.cart.unchecked.v1.';
type Line = Pick<CartItem, 'id' | 'productId' | 'unitId'> & Partial<Pick<CartItem, 'checked'>>;
const identity = (line: Line) => JSON.stringify([line.productId || line.id, line.unitId || '']);

export function readUncheckedCartLines(owner: string, storage: Storage): Set<string> {
  if (!owner) return new Set();
  try {
    const value: unknown = JSON.parse(storage.getItem(prefix + owner) ?? '[]');
    return new Set(Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

export function restoreCartLineCheck(line: Line, unchecked: ReadonlySet<string>): boolean {
  return !unchecked.has(identity(line));
}

export function saveUncheckedCartLines(owner: string, lines: readonly Line[], storage: Storage) {
  if (!owner) return;
  try {
    const excluded = lines.filter(line => line.checked === false).map(identity);
    if (excluded.length) storage.setItem(prefix + owner, JSON.stringify(excluded));
    else storage.removeItem(prefix + owner);
  } catch { /* The in-memory selection stays authoritative if browser storage is unavailable. */ }
}
