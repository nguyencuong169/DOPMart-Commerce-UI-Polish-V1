import type { Product } from '../types';

export type CatalogSource = 'all' | 'dop' | 'partner';
type SellerProduct = Pick<Product, 'partnerStore' | 'partnerStoreId'>;

export function productSeller(product?: SellerProduct | null) {
  const storeId = product?.partnerStoreId || product?.partnerStore?.id || null;
  return {
    storeId,
    name: storeId ? product?.partnerStore?.name.trim() || 'Gian hàng liên kết' : 'DOP Mart',
    voucherEligible: storeId ? product?.partnerStore?.voucherEligible : true,
    selfFulfilled: storeId ? product?.partnerStore?.selfFulfilled === true : false,
  };
}

export function matchesCatalogSource(product: SellerProduct, source: CatalogSource) {
  const partner = !!productSeller(product).storeId;
  return source === 'all' || (source === 'partner' ? partner : !partner);
}

/** Seller IDs, not display names, define a fulfilment boundary. Do not alter line identities. */
export function groupSellerLines<T>(
  lines: readonly T[],
  readProduct: (line: T) => SellerProduct | null | undefined,
) {
  const groups = new Map<string | null, ReturnType<typeof productSeller> & { lines: T[] }>();
  for (const line of lines) {
    const seller = productSeller(readProduct(line));
    const existing = groups.get(seller.storeId);
    if (existing) {
      if (existing.name === 'Gian hàng liên kết') existing.name = seller.name;
      if (existing.voucherEligible === undefined) existing.voucherEligible = seller.voucherEligible;
      existing.selfFulfilled ||= seller.selfFulfilled;
      existing.lines.push(line);
    } else {
      groups.set(seller.storeId, { ...seller, lines: [line] });
    }
  }
  return [...groups.values()];
}

export function displayedSellerGroups<T>(
  lines: readonly T[],
  readProduct: (line: T) => SellerProduct | null | undefined,
  enabled: boolean,
) {
  if (enabled && lines.some(line => !!productSeller(readProduct(line)).storeId)) {
    return groupSellerLines(lines, readProduct);
  }
  return [{ storeId: null, name: '', voucherEligible: true, selfFulfilled: false, lines }];
}

/** Keep the reviewed voucher payload deterministic and never apply vouchers to unselected shops. */
export function selectedSellerVoucherCodes(
  storeIds: readonly (string | null)[],
  raw: Readonly<Record<string, string>>,
) {
  return Object.fromEntries([...new Set(storeIds)]
    .filter((id): id is string => !!id)
    .sort()
    .flatMap(id => {
      // Read the key even when missing so a newly typed reactive field invalidates a quote.
      const value = raw[id];
      const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
      return code ? [[id, code]] : [];
    }));
}

export interface SellerQuote {
  partnerStoreId: string | null;
  sellerName: string;
  subtotal: number;
  shippingFee: number;
  discount: number;
  total: number;
  voucherCode: string | null;
  voucherEligible?: boolean;
  voucherEligibleSubtotal?:number;
}
export interface SellerOrderSummary extends SellerQuote {
  id: string;
  status: string;
}

/** Preserve the receipt total; only summarize the saved portions after a partial cancellation. */
export function nonCancelledSellerTotal(
  parts?: readonly Pick<SellerOrderSummary, 'status' | 'total'>[],
): number | null {
  if (!parts?.some(part => part.status === 'cancelled')) return null;
  const remaining = parts.filter(part => part.status !== 'cancelled');
  if (!remaining.length || remaining.some(part => !Number.isSafeInteger(part.total) || part.total < 0)) return null;
  const total = remaining.reduce((sum, part) => sum + part.total, 0);
  return Number.isSafeInteger(total) ? total : null;
}

/** Fail closed if an older API cannot confirm a separate seller payable. */
export function hasMatchingSellerBreakdown(
  quote: { total: number; sellerOrders?: readonly SellerQuote[] },
  sellerIds: readonly (string | null)[],
) {
  if (!Array.isArray(quote.sellerOrders)) return false;
  const expected = new Set(sellerIds);
  const received = new Set<string | null>();
  let payable = 0;
  for (const seller of quote.sellerOrders) {
    if (!seller || !expected.has(seller.partnerStoreId) || received.has(seller.partnerStoreId)) return false;
    if (![seller.subtotal, seller.shippingFee, seller.discount, seller.total].every(value => Number.isSafeInteger(value) && value >= 0)) return false;
    if (seller.subtotal + seller.shippingFee - seller.discount !== seller.total) return false;
    received.add(seller.partnerStoreId);
    payable += seller.total;
  }
  return received.size === expected.size && payable === quote.total;
}
