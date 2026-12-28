/** Shared storefront data contract for DOP's stored-value tender, never UI or CSS. */
export type PrepaidMode = 'self' | 'gift';
export type PrepaidSelection = { planId: string; recipientEmail?: string; mode: PrepaidMode };
export type PrepaidPlan = { id: string; name: string; faceValue: number; price: number; active: boolean };
export type PrepaidPurchase = Omit<PrepaidPlan, 'active'> & {
  planId: string; requestKey?: string; recipientEmail?: string; mode: PrepaidMode; linkExpiresAt?:string; expiresAt?:string; designated?:boolean; status: 'PENDING' | 'CONFIRMED' | 'EXPIRED' | 'CANCELLED' | 'SUSPENDED' | 'REVERSED';
  createdAt: string; confirmedAt?: string | null; claimed: boolean; claimCode?: string;
};
export type PrepaidCard = {
  id: string; purchaseId: string; name: string; faceValue: number; balance: number; fullPriceOnly?:boolean;
  status: 'UNCLAIMED' | 'ACTIVE' | 'USED' | 'SUSPENDED' | 'REVERSED'; createdAt: string; claimedAt?: string | null;
};
export type PrepaidEntry = {
  id: string; cardId: string; orderId?: string | null; kind: 'ISSUE' | 'DEBIT' | 'REFUND' | 'REVERSAL'; amount: number; balanceAfter?: number; createdAt: string;
};
export type PrepaidWallet = { cards: PrepaidCard[]; purchases: PrepaidPurchase[]; entries: PrepaidEntry[] };
export type PrepaidQuote = { balance: number; eligible: number; applied: number; remaining: number };
type PrepaidTotals = { total?: unknown; amountDue?: unknown; prepaid?: unknown; prepaidAmount?: unknown; appliedVoucherCode?: unknown; discount?: unknown; sellerOrders?: unknown };
const amount = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

/** A changed or malformed quote cannot lower a payable total. */
export function readPrepaidQuote(value: PrepaidTotals | null | undefined): PrepaidQuote | null {
  if (!value?.prepaid || typeof value.prepaid !== 'object') return null;
  const { balance, eligible, applied, remaining } = value.prepaid as Record<string, unknown>;
  if (!amount(balance) || !amount(eligible) || !amount(applied) || !amount(remaining) ||
    !amount(value.total) || !amount(value.amountDue) || eligible > value.total ||
    applied > Math.min(balance, eligible) || balance - applied !== remaining ||
    value.total - applied !== value.amountDue) return null;
  if (applied > 0 && (Boolean(value.appliedVoucherCode) ||
    (amount(value.discount) && value.discount > 0) ||
    (Array.isArray(value.sellerOrders) && value.sellerOrders.some(part => part?.voucherCode)))) return null;
  return { balance, eligible, applied, remaining };
}

export function readPrepaidSettlement(value: PrepaidTotals | null | undefined) {
  if (!amount(value?.total) || !amount(value?.amountDue) || !amount(value?.prepaidAmount) ||
    !value.prepaidAmount || value.total - value.prepaidAmount !== value.amountDue) return null;
  return { applied: value.prepaidAmount, due: value.amountDue };
}

export function parsePrepaidCode(input: unknown) {
  if (typeof input !== 'string') return null;
  const value = input.trim();
  return /^[A-Za-z0-9_-]{1,100}\.[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
}

export function giftInput(value:string) {
  const raw=value.trim();
  if(!/^https?:[/][/]/i.test(raw)) return parsePrepaidCode(raw);
  try {
    const fragment=new URL(raw).hash.slice(1);
    const legacy=fragment.startsWith('nhan-the?');
    return parsePrepaidCode(new URLSearchParams(legacy?fragment.slice(9):fragment).get(legacy?'ma':'claim'));
  } catch { return null; }
}
export const giftStates:Record<string,string>={
  EXPIRED:'Hết hạn thanh toán',CANCELLED:'Đã hủy',SUSPENDED:'Tạm khóa',REVERSED:'Đã đảo phát hành'
};

/** Keep persisted notification text meaningful for older clients. Visually split
 * only transaction notices, preserving unknown sentences verbatim and never
 * deriving a money value from a different order or seller. */
export function isPrepaidFinancialNotice(body: string, kind: string): boolean {
  return kind === 'prepaid' || kind === 'prepaid_request' ||
    (kind.startsWith('order_') && /(?:từ thẻ|vào thẻ|số dư thẻ|tiền ngoài thẻ)/i.test(body));
}
export function prepaidNoticeLines(body: string, kind: string): string[] {
  if (!isPrepaidFinancialNotice(body,kind)) return [body];
  const sentences = body.split(/(?<=\.)\s+(?=\p{Lu})|\n+/u).map(line => line.trim()).filter(Boolean);
  return sentences.map(line => line
    .replace(/^Đã dùng (.+) từ thẻ\.$/u, 'Đã trừ thẻ · $1')
    .replace(/^Số dư thẻ khả dụng: (.+)\.$/u, 'Số dư · $1')
    .replace(/^Số dư của thẻ: (.+)\.$/u, 'Số dư · $1')
    .replace(/^Đã dùng hết số dư thẻ khả dụng\.$/u, 'Số dư · 0đ (đã dùng hết)')
    .replace(/^Không cần trả thêm\.$/u, 'Không thu COD · 0đ')
    .replace(/^Còn trả (.+) khi nhận hàng\.$/u, 'COD khi nhận hàng · $1')
    .replace(/^Đã hoàn (.+) vào thẻ\.$/u, 'Hoàn vào thẻ · $1')
    .replace(/^Tiền ngoài thẻ của đơn: (.+)\.$/u, 'Tiền ngoài thẻ · $1')
    .replace(/^Mệnh giá (.+)\.$/u, 'Mệnh giá · $1')
    .replace(/^Cần thanh toán (.+) tại DOP Mart\.$/u, 'Thanh toán tại quầy · $1')
    .replace(/^Đã xác nhận (.+)\.$/u, 'Đã xác nhận tiền · $1')
    .replace(/^DOP Mart còn thu (.+)\.$/u, 'DOP Mart còn thu · $1'));
}
export function prepaidNoticeParts(line: string): {text:string; money:boolean}[] {
  const matches = /(?:\d{1,3}(?:[.\u00a0 ]\d{3})+|\d+)\s?[đ₫](?!\p{L})/gu;
  const parts: {text:string;money:boolean}[] = [];
  let cursor = 0;
  for (const match of line.matchAll(matches)) {
    if (match.index! > cursor) parts.push({text:line.slice(cursor,match.index),money:false});
    parts.push({text:match[0],money:true});
    cursor = match.index! + match[0].length;
  }
  if (cursor < line.length) parts.push({text:line.slice(cursor),money:false});
  return parts;
}
