import type { PartnerStorePublic, Product } from '../types';
import { smallestHomeUnit } from './homeSaleUnit';

export interface HomeCommunityOffer {
  storeId: string;
  storeName: string;
  productId: string;
  unitId: string;
  productName: string;
  unitName: string;
  price: number;
}

/** Public storefront previews only. Never infer stock, price or shop status. */
export function selectHomeCommunityOffers(stores: readonly PartnerStorePublic[]): HomeCommunityOffer[] {
  const firstByStore: HomeCommunityOffer[] = [];
  const extras: HomeCommunityOffer[] = [];
  const seen = new Set<string>();

  for (const store of stores) {
    if (store.status !== 'ACTIVE' || !store.isOpenNow || store.availability !== 'open' ||
        !store.id || !store.name?.trim()) continue;

    let first = true;
    for (const product of store.previewProducts ?? []) {
      // The public endpoint selects active, non-combo products. Treat an
      // inconsistent seller identity or explicitly inactive listing as invalid.
      if (product.category === 'combo' || (product as Product & {active?: boolean}).active === false ||
          !product.id || !product.name?.trim() || seen.has(product.id) ||
          (product.partnerStoreId && product.partnerStoreId !== store.id)) continue;
      const unit = smallestHomeUnit(product);
      const available = product.inventory?.availableQuantity;
      if (!unit || !unit.name?.trim() || (unit.productId && unit.productId !== product.id) ||
          typeof available !== 'number' || !Number.isFinite(available) ||
          available < unit.multiplier) continue;

      seen.add(product.id);
      const offer = {
        storeId: store.id, storeName: store.name,
        productId: product.id, productName: product.name,
        unitId: unit.id, unitName: unit.name, price: unit.price,
      };
      if (first) firstByStore.push(offer);
      else extras.push(offer);
      first = false;
    }
    // Give two different shops a chance before repeating one, preserving API order.
    if (firstByStore.length >= 2) break;
  }
  return [...firstByStore, ...extras].slice(0, 2);
}
