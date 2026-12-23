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
export const popularFirst = (a: Dated & { salesRank?: number | null; bestSellerRank?: number | null }, b: Dated & { salesRank?: number | null; bestSellerRank?: number | null }) =>
  (a.salesRank ?? a.bestSellerRank ?? Infinity) - (b.salesRank ?? b.bestSellerRank ?? Infinity) || newestFirst(a, b);
