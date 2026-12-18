export const voucherStates = {
  active: { label: 'Đang chạy', tone: 'neon' },
  scheduled: { label: 'Sắp diễn ra', tone: 'sky' },
  expired: { label: 'Hết hạn', tone: 'coral' },
  exhausted: { label: 'Hết lượt', tone: 'coral' },
  paused: { label: 'Tạm dừng', tone: 'amber' },
  unsupported: { label: 'Không áp dụng', tone: 'amber' },
} as const;

export function voucherStatus(voucher: {
  kind: string;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
  quantityLimit: number;
  usedCount?: number;
}, now: number): keyof typeof voucherStates {
  if (voucher.kind === 'shipping') return 'unsupported';
  if (voucher.endsAt && Date.parse(voucher.endsAt) <= now) return 'expired';
  if (!voucher.active) return 'paused';
  if (voucher.startsAt && Date.parse(voucher.startsAt) > now) return 'scheduled';
  if (voucher.quantityLimit > 0 && (voucher.usedCount ?? 0) >= voucher.quantityLimit) return 'exhausted';
  return 'active';
}
