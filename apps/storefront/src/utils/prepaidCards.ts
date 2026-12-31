import { parsePrepaidCode } from '../../../prepaid-commerce';
export type { PrepaidCard, PrepaidEntry, PrepaidPlan, PrepaidPurchase, PrepaidWallet } from '../../../prepaid-commerce';

// Shared V1 denominations keep their approved colours in every Gift surface.
export const v1GiftDenomination = (face:number) => ({100000:'jade',200000:'sapphire',300000:'ruby',500000:'gold',1000000:'amethyst'} as Record<number,string>)[face] ?? 'neutral';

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
