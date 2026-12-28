import type { Product } from '../types';
import { formatMoney } from './formatMoney';

export type PromoThreshold = {
  code: string;
  kind: string;
  value: number;
  minimum: number;
};

export type VoucherProgressState = {
  unlocked: boolean;
  pct: number;
  code: string;
  label: string;
};

/** UI estimate only; the API revalidates the exact unit and price at checkout. */
export function isDopVoucherEligible(product:Product|undefined|null,unitId:string|undefined,price:number) {
  if(!product||product.id.startsWith('combo:')||product.category==='combo'||product.partnerStoreId||product.partnerStore?.id)return false;
  const unit=unitId?product.units?.find(u=>u.id===unitId):
    product.units?.find(u=>u.isDefault)??product.units?.find(u=>u.multiplier===1);
  if(unitId&&product.units?.length&&!unit)return false;
  const oldPrice=unit?unit.oldPrice:product.oldPrice;
  return !(oldPrice!=null&&oldPrice>price);
}

export function promoBenefitText(promo: PromoThreshold): string {
  if (promo.kind === 'percent') return `giảm ${promo.value}%`;
  if (promo.kind === 'shipping') return `ưu đãi giao hàng ${formatMoney(promo.value)}`;
  return `giảm ${formatMoney(promo.value)}`;
}

export function normalizePromoThresholds(rows: PromoThreshold[]): PromoThreshold[] {
  return [...rows]
    .filter((p) => p.minimum > 0)
    .sort((a, b) => a.minimum - b.minimum);
}

export function computeVoucherProgress(
  subtotal: number,
  promos: PromoThreshold[],
): VoucherProgressState | null {
  if (!promos.length || subtotal <= 0) return null;
  const nextPromo = promos.find((p) => subtotal < p.minimum);
  if (nextPromo) {
    const missing = Math.max(0, nextPromo.minimum - subtotal);
    const pct = Math.min(96, Math.max(8, Math.round((subtotal / nextPromo.minimum) * 100)));
    return {
      unlocked: false,
      pct,
      code: nextPromo.code,
      label: `Thêm ${formatMoney(missing)} món nguyên giá để mở khóa mã ${nextPromo.code} (${promoBenefitText(nextPromo)})`,
    };
  }
  const bestUnlocked = [...promos].reverse().find((p) => subtotal >= p.minimum);
  if (!bestUnlocked) return null;
  return {
    unlocked: true,
    pct: 100,
    code: bestUnlocked.code,
    label: `Món nguyên giá đủ điều kiện dùng mã ${bestUnlocked.code} (${promoBenefitText(bestUnlocked)})`,
  };
}
