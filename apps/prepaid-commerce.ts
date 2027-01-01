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
  revision?: number; ledgerCount?: number; ledgerVersion?: string;
};
export type PrepaidEntry = {
  id: string; cardId: string; orderId?: string | null; kind: 'ISSUE' | 'DEBIT' | 'REFUND' | 'REVERSAL'; amount: number; balanceAfter?: number; createdAt: string;
};
export type PrepaidWallet = { cards: PrepaidCard[]; purchases: PrepaidPurchase[]; entries: PrepaidEntry[] };
export type PrepaidQuote = { balance: number; eligible: number; applied: number; remaining: number };
/** Validate before publishing a wallet/history read. A successful HTTP status
 * is not evidence that a malformed financial snapshot is authoritative. */
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const date = (v: unknown): boolean => text(v) && Number.isFinite(Date.parse(v));
const optionalDate = (v: unknown): boolean => v == null || date(v);
const integer = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);
const version = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const unique = (items: readonly {id:string}[]) => new Set(items.map(x=>x.id)).size === items.length;

function isPrepaidCard(v: unknown): v is PrepaidCard {
  if (!object(v) || !text(v.id) || !text(v.purchaseId) || !text(v.name) ||
      !integer(v.faceValue) || v.faceValue <= 0 || !integer(v.balance) || v.balance < 0 || v.balance > v.faceValue ||
      !['ACTIVE','USED','SUSPENDED','REVERSED'].includes(String(v.status)) ||
      (v.status === 'ACTIVE' && !v.balance) || (['USED','REVERSED'].includes(String(v.status)) && v.balance !== 0) ||
      !date(v.createdAt) || !optionalDate(v.claimedAt) ||
      (v.fullPriceOnly !== undefined && typeof v.fullPriceOnly !== 'boolean') ||
      (v.revision !== undefined && (!integer(v.revision) || v.revision < 0)) ||
      ((v.ledgerVersion !== undefined || v.ledgerCount !== undefined) &&
        (!version(v.ledgerVersion) || !integer(v.ledgerCount) || v.ledgerCount < 1))) return false;
  return true;
}
function isPrepaidPurchase(v: unknown): v is PrepaidPurchase {
  return object(v) && text(v.id) && text(v.planId) && text(v.name) &&
    integer(v.faceValue) && v.faceValue > 0 && integer(v.price) && v.price > 0 && v.price <= v.faceValue &&
    ['self','gift'].includes(String(v.mode)) && ['PENDING','CONFIRMED','EXPIRED','CANCELLED','SUSPENDED','REVERSED'].includes(String(v.status)) &&
    typeof v.claimed === 'boolean' && date(v.createdAt) && optionalDate(v.expiresAt) && optionalDate(v.confirmedAt) &&
    optionalDate(v.linkExpiresAt) && (v.requestKey == null || text(v.requestKey)) &&
    (v.designated === undefined || typeof v.designated === 'boolean') &&
    (v.claimCode == null || (v.status === 'CONFIRMED' && v.mode === 'gift' && !v.claimed &&
      parsePrepaidCode(v.claimCode) !== null && String(v.claimCode).split('.')[0] === v.id));
}
function isPrepaidEntry(v: unknown): v is PrepaidEntry {
  return object(v) && text(v.id) && text(v.cardId) && date(v.createdAt) &&
    ['ISSUE','DEBIT','REFUND','REVERSAL'].includes(String(v.kind)) && integer(v.amount) &&
    (['DEBIT','REVERSAL'].includes(String(v.kind)) ? v.amount < 0 : v.amount > 0) &&
    integer(v.balanceAfter) && v.balanceAfter >= 0 && (v.orderId == null || text(v.orderId));
}
export function readPrepaidWallet(v: unknown): PrepaidWallet {
  if (!object(v) || !Array.isArray(v.cards) || !Array.isArray(v.purchases) || !Array.isArray(v.entries) ||
      !v.cards.every(isPrepaidCard) || !v.purchases.every(isPrepaidPurchase) || !v.entries.every(isPrepaidEntry) ||
      !unique(v.cards) || !unique(v.purchases) || !unique(v.entries) ||
      new Set(v.cards.map(c=>c.purchaseId)).size !== v.cards.length)
    throw Error('Invalid prepaid wallet');
  const cards = new Map(v.cards.map(c=>[c.id,c]));
  const newest = new Set<string>();
  for (const e of v.entries) {
    const card = cards.get(e.cardId);
    if (!card || e.balanceAfter! > card.faceValue ||
        (!newest.has(card.id) && e.balanceAfter !== card.balance)) throw Error('Invalid prepaid ledger');
    newest.add(card.id);
  }
  if (!Number.isSafeInteger(v.cards.reduce((sum,c)=>sum+(c.status==='ACTIVE'?c.balance:0),0)))
    throw Error('Invalid prepaid total');
  return {cards:v.cards,purchases:v.purchases,entries:v.entries};
}
export type PrepaidHistory = {card:PrepaidCard;entries:PrepaidEntry[];pagination:{page:number;pageSize:number;entryCount:number;snapshot?:string}};
export function readPrepaidHistory(v:unknown, id:string, page:number):PrepaidHistory {
  if (!object(v) || !isPrepaidCard(v.card) || v.card.id!==id || !Array.isArray(v.entries) ||
      !v.entries.every(isPrepaidEntry) || !unique(v.entries) || !object(v.pagination) ||
      v.pagination.page!==page || !integer(v.pagination.entryCount) || v.pagination.entryCount<0 ||
      (v.pagination.pageSize!==undefined && v.pagination.pageSize!==100) ||
      (v.pagination.snapshot!==undefined && !version(v.pagination.snapshot)) ||
      (v.card.ledgerVersion!==undefined && (v.pagination.snapshot!==v.card.ledgerVersion || v.pagination.entryCount!==v.card.ledgerCount)) ||
      v.entries.length!==Math.max(0,Math.min(100,v.pagination.entryCount-(page-1)*100)) ||
      v.entries.some(e=>e.cardId!==id || e.balanceAfter!>(v.card as PrepaidCard).faceValue) ||
      (page===1 && v.entries.length && v.entries[0].balanceAfter!==v.card.balance))
    throw Error('Invalid prepaid history');
  return {card:v.card,entries:v.entries,pagination:{page,pageSize:100,entryCount:v.pagination.entryCount,snapshot:v.pagination.snapshot as string|undefined}};
}
export function samePrepaidCard(a:PrepaidCard,b:PrepaidCard) {
  return a.id===b.id && a.purchaseId===b.purchaseId && a.faceValue===b.faceValue && a.balance===b.balance &&
    a.status===b.status && a.revision===b.revision && a.fullPriceOnly===b.fullPriceOnly &&
    a.ledgerVersion===b.ledgerVersion && a.ledgerCount===b.ledgerCount;
}
export type PrepaidCardFilter = 'active'|'suspended'|'closed';
export const prepaidCardFilter = (card:PrepaidCard):PrepaidCardFilter =>
  card.status==='SUSPENDED'?'suspended':card.status==='ACTIVE'?'active':'closed';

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
