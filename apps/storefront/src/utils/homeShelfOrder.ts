import { discountPercent } from './discountPercent';

type Dated = { id: string; createdAt?: string | null };
type Priced = Dated & { price: number; oldPrice?: number | null };

const time = (value?: string | null) => {
  const ms = value ? Date.parse(value) : NaN;
  return Number.isFinite(ms) ? ms : 0;
};

/** "DOP New": the newest products first, so a short row always shows what just arrived. */
export const newestFirst = (a: Dated, b: Dated) => time(b.createdAt) - time(a.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** "DOP Deals": the deepest markdown first. */
export const deepestDiscountFirst = (a: Priced, b: Priced) =>
  discountPercent(b.price, b.oldPrice) - discountPercent(a.price, a.oldPrice) || newestFirst(a, b);

/** Default catalog order: real 30-day sales rank first, then the newest products. */
const realSalesRank = (p: { salesRank?: number | null }) =>
  typeof p.salesRank === 'number' && Number.isFinite(p.salesRank) && p.salesRank > 0 ? p.salesRank : Infinity;
export const popularFirst = (a: Dated & { salesRank?: number | null; bestSellerRank?: number | null }, b: Dated & { salesRank?: number | null; bestSellerRank?: number | null }) =>
  realSalesRank(a) - realSalesRank(b) || newestFirst(a, b);

/** bestSellerRank orders the home shelf, including synthetic fills. Only salesRank
 * attests to real completed sales in the last 30 days. Never promote all of the
 * shelf as "most bought" when even one of its displayed products is a fallback.
 */
export function bestShelfPresentation(items: readonly { salesRank?: number | null }[]) {
  const ranked = items.filter(item => typeof item.salesRank === 'number' && item.salesRank > 0).length;
  if (ranked > 0 && ranked === items.length) {
    return { title: 'DOP Best Seller', kicker: 'ĐƯỢC MUA NHIỀU', mode: 'best' };
  }
  return { title: 'DOP gợi ý', kicker: ranked > 0 ? 'BÁN CHẠY & GỢI Ý' : 'GỢI Ý HÔM NAY', mode: 'all' };
}
