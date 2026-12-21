export interface SellerPriceLine { productId: string; quantity: number; unitPrice: number; sourceComboId?: string | null }
export interface SellerIdentity { id: string; name: string; ownerCustomerId: string | null }

export function sellerKeyOf(store?: SellerIdentity | null, line?: { sourceComboId?:string|null }) { return store && !line?.sourceComboId ? 'STORE:' + store.id : 'DOP'; }

/** Slice existing, exact checkout unit prices. Catalog prices and stock never enter totals here. */
export function buildSellerBuckets(lines: readonly SellerPriceLine[], stores: ReadonlyMap<string, SellerIdentity | null>) {
  const buckets = new Map<string, {
    sellerKey: string; partnerStoreId: string | null; sellerName: string; managedBySeller: boolean; subtotal: number;
  }>();
  for (const line of lines) {
    const store = stores.get(line.productId);
    if (store?.ownerCustomerId && line.sourceComboId) throw new Error('PARTNER_COMBO');
    const key = sellerKeyOf(store,line);
    const seller = key === 'DOP' ? null : store;
    if (!buckets.has(key)) buckets.set(key, {
      sellerKey: key, partnerStoreId: seller?.id ?? null, sellerName: seller?.name ?? 'DOP Mart',
      managedBySeller: !!seller?.ownerCustomerId, subtotal: 0,
    });
    buckets.get(key)!.subtotal += line.unitPrice * line.quantity;
  }
  return [...buckets.values()].sort((a,b) => a.sellerKey.localeCompare(b.sellerKey,'en'));
}

/** An umbrella receipt stays open until all sellers finish; individual statuses remain authoritative. */
export function combinedSellerStatus(states: readonly string[]) {
  if (!states.length) throw new Error('No fulfillment');
  if (states.every(s => s === 'cancelled')) return 'cancelled';
  if (states.every(s => s === 'completed' || s === 'cancelled')) return 'completed';
  if (states.some(s => s === 'shipping' || s === 'completed')) return 'shipping';
  if (states.some(s => s === 'pending')) return 'pending';
  return 'confirmed';
}
