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
      label: `Mua thêm ${formatMoney(missing)} để mở khóa mã ${nextPromo.code} (${promoBenefitText(nextPromo)})`,
    };
  }
  const bestUnlocked = [...promos].reverse().find((p) => subtotal >= p.minimum);
  if (!bestUnlocked) return null;
  return {
    unlocked: true,
    pct: 100,
    code: bestUnlocked.code,
    label: `Đơn đủ điều kiện dùng mã ${bestUnlocked.code} (${promoBenefitText(bestUnlocked)})`,
  };
}
