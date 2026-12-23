import type { Product, ProductUnit } from '../types';
import { discountPercent } from '../utils/discountPercent';
import { stockLimit } from '../utils/guestCart';
import { stageSellerClosedLabel } from '../utils/stageSellerDiscovery';
import { homeUnitDisplay } from '../utils/homeSaleUnit';

export type DealSpotlight = { product: Product; display: Product; unit?: ProductUnit; packs: Product[]; remaining: number };
type Artwork = ReadonlyMap<string, { items: Product[]; remaining: number }>;

// The editorial stage is an actual offer, never a synthetic bundle or a
// discount inferred from a different unit. Its position is independent of filters.
export function selectDealSpotlight(products: readonly Product[], artwork: Artwork): DealSpotlight | undefined {
  const eligible = products.filter(p => !stageSellerClosedLabel(p) && stockLimit(p) > 0);
  for (const product of eligible) {
    if (product.category !== 'combo' || !discountPercent(product.price, product.oldPrice)) continue;
    const art = artwork.get(product.id);
    if (!art?.items.length || art.items.some(p => !p.imagePath)) continue;
    return { product, display: product, packs: art.items, remaining: art.remaining };
  }
  for (const product of eligible) {
    if (product.category === 'combo') continue;
    // Match the catalog offer using its real default unit, not a pack's price
    // presented as the single unit. The same ID is sent to the basket.
    const unit = product.units?.find(u => u.isDefault) ?? product.units?.[0];
    if (unit && (!Number.isSafeInteger(unit.multiplier) || unit.multiplier < 1 || !stockLimit(product, unit.multiplier))) continue;
    const display = unit ? homeUnitDisplay(product, unit) : product;
    if (!display.imagePath || !discountPercent(display.price, display.oldPrice)) continue;
    return { product, display, unit, packs: [display], remaining: 0 };
  }
}
