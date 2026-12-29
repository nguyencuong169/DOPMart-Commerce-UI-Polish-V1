import type { CartItem, Product, ProductUnit } from '../types';
import { purchasePlan } from './productPurchase';
import { productSeller } from './v1SellerDisplay';

export type PdpPairPick = {
  productId: string;
  name: string;
  unitId: string;
  unitName: string;
  multiplier: number;
  price: number;
  sellerId: string | null;
  state: 'remaining' | 'uncertain' | 'confirmed';
};
export type PdpPairAttempt = { destination: string; items: [PdpPairPick, PdpPairPick] };

export function pdpPairPick(product: Product, unit?: ProductUnit | null): PdpPairPick {
  return {
    productId: product.id, name: product.name, unitId: unit?.id ?? '', unitName: unit?.name ?? product.unit,
    multiplier: unit?.multiplier ?? 1, price: unit?.price ?? product.price,
    sellerId: productSeller(product).storeId, state: 'remaining',
  };
}

// Never silently replace a selected pack, its price, or its seller when retrying or preparing the next leg.
export function stillMatchesPdpPairPick(pick: PdpPairPick, products: readonly Product[], lines: readonly CartItem[]) {
  const product = products.find(row => row.id === pick.productId);
  if (!product || (product as Product & { active?: boolean }).active === false ||
      product.category === 'combo' || product.partnerStore?.isOpenNow === false ||
      productSeller(product).storeId !== pick.sellerId) return false;
  const unit = product.units?.find(row => row.id === pick.unitId);
  if (pick.unitId ? !unit : !!product.units?.length) return false;
  return (unit?.multiplier ?? 1) === pick.multiplier && (unit?.price ?? product.price) === pick.price
    && Number.isSafeInteger(pick.price) && pick.price >= 0
    && purchasePlan(product, lines, 1, unit).canAdd;
}

export function pdpPairQuantity(pick: PdpPairPick, cart: readonly CartItem[]) {
  return cart.find(row => (row.productId ?? row.id.split(':')[0]) === pick.productId &&
    (row.unitId ?? '') === pick.unitId)?.qty ?? 0;
}

// One recovery journal per PDP product + verified account (or guests) in this tab.
// Keep the original destination inside the journal even if the browsing target changes.
export function pdpPairKey(owner: string, productId: string) {
  return 'dop.pdp-pair.v1:' + JSON.stringify([owner, productId]);
}
function validPick(row: unknown): row is PdpPairPick {
  if (!row || typeof row !== 'object') return false;
  const p = row as Partial<PdpPairPick>;
  return typeof p.productId === 'string' && !!p.productId && typeof p.name === 'string' &&
    typeof p.unitId === 'string' && typeof p.unitName === 'string' &&
    Number.isSafeInteger(p.multiplier) && p.multiplier! > 0 &&
    Number.isSafeInteger(p.price) && p.price! >= 0 &&
    (p.sellerId === null || typeof p.sellerId === 'string') &&
    (p.state === 'remaining' || p.state === 'uncertain' || p.state === 'confirmed');
}
export function readPdpPair(storage: Pick<Storage, 'getItem'>, key: string, productId: string): PdpPairAttempt | null {
  const raw = storage.getItem(key);
  if (!raw) return null;
  let row: Partial<PdpPairAttempt>;
  try { row = JSON.parse(raw); } catch { return null; }
  if (!row || typeof row.destination !== 'string' || !Array.isArray(row.items) || row.items.length !== 2 ||
      !row.items.every(validPick) || row.items[0].productId !== productId ||
      row.items[0].productId === row.items[1].productId ||
      row.items.every(item => item.state === 'remaining')) return null;
  return row as PdpPairAttempt;
}
export function writePdpPair(storage: Pick<Storage, 'getItem' | 'setItem'>, key: string, attempt: PdpPairAttempt) {
  const value = JSON.stringify(attempt);
  storage.setItem(key, value);
  if (storage.getItem(key) !== value) throw Error('Chưa lưu được yêu cầu mua cùng.');
}
