import type { PrepaidPlan } from '../../../prepaid-commerce';
import { parsePrepaidCode } from '../../../prepaid-commerce';
export type { PrepaidCard, PrepaidEntry, PrepaidPlan, PrepaidPurchase, PrepaidWallet } from '../../../prepaid-commerce';

// Shared V1 denominations keep their approved colours in every Gift surface.
export const v1GiftDenomination = (face:number) => ({100000:'jade',200000:'sapphire',300000:'ruby',500000:'gold',1000000:'amethyst'} as Record<number,string>)[face] ?? 'neutral';

export const v1GiftHeroName=(face:number)=>({100000:'Hulk',200000:'Captain America',300000:'Iron Man',500000:'Wolverine',1000000:'Black Panther'} as Record<number,string>)[face];

export type V1GiftConcept = 'break-club' | 'hero-arena';
export const isV1GiftConcept = (value: unknown): value is V1GiftConcept => value === 'break-club' || value === 'hero-arena';
export const v1BreakName = (face:number) => ({100000:'Fresh Break',200000:'Good Break',300000:'Happy Break',500000:'Golden Break',1000000:'VIP Break'} as Record<number,string>)[face] ?? 'DOP Break';

export function v1GiftUsage(plan: Pick<PrepaidPlan, 'faceValue'> & Partial<Pick<PrepaidPlan, 'price'>>) {
  return {
    use: 'Chờ đối soát, lưu ví hoặc tặng thẻ. Trừ dần số dư tại DOP Mart.',
    notice: (plan.price ?? plan.faceValue) < plan.faceValue
      ? 'Chỉ món lẻ nguyên giá. Không dùng combo, món giảm giá, gian hàng liên kết; không cộng dồn voucher.'
      : 'Chỉ dùng tại DOP Mart; không dùng cho gian hàng liên kết hoặc phí giao hàng.',
  };
}

export const featuredV1GiftPlans=(plans:PrepaidPlan[],exactId="")=>plans.filter(p=>p.active&&(p.faceValue!==100000||p.id===exactId)).sort((a,b)=>a.faceValue-b.faceValue||a.id.localeCompare(b.id));

export function readPrepaidPlans(rows: unknown): PrepaidPlan[] {
  if (!Array.isArray(rows)) throw Error('Invalid Gift catalogue');
  const ids = new Set<string>();
  for (const p of rows) {
    if (!p || typeof p.id !== 'string' || !p.id.trim() || ids.has(p.id) ||
      typeof p.name !== 'string' || !p.name.trim() || typeof p.active !== 'boolean' ||
      !Number.isSafeInteger(p.faceValue) || p.faceValue <= 0 ||
      !Number.isSafeInteger(p.price) || p.price <= 0 || p.price > p.faceValue)
      throw Error('Invalid Gift plan');
    ids.add(p.id);
  }
  return rows.filter(p => p.active);
}

export const prepaidRoute = "/prepaid";
export const prepaidClaimAnchor = "#nhan-the";

export function parsePrepaidGiftFragment(fragment: string) {
  const params = fragment.startsWith("#nhan-the?") ? fragment.slice("#nhan-the?".length) : fragment.replace(/^#/, '');
  const code = new URLSearchParams(params).get(fragment.startsWith("#nhan-the?") ? "ma" : "claim")?.trim();
  return parsePrepaidCode(code);
}
export function prepaidGiftPath(code: string) {
  const parsed = parsePrepaidCode(code);
  return parsed ? prepaidRoute + "#claim=" + encodeURIComponent(parsed) : null;
}
export function prepaidPaymentLabel(order: {payment?: string; prepaidAmount?: number; amountDue?: number; remainingAmountDue?: number; prepaidRefunded?: number}) {
  const retained = Math.max(0, (order.prepaidAmount ?? 0) - (order.prepaidRefunded ?? 0));
  const remaining = order.remainingAmountDue ?? order.amountDue;
  if (retained > 0 && remaining === 0) return "Đã thanh toán bằng thẻ trả trước";
  if (retained > 0 && remaining != null) return "Thẻ trả trước và thanh toán khi nhận hàng (COD)";
  return order.payment === "cod" ? "Khi nhận hàng (COD)" : order.payment ?? "";
}
