const stateLabels = {
  disabled: 'Đã tắt',
  scheduled: 'Chưa đến ngày',
  active: 'Đang hiệu lực',
  exhausted: 'Hết lượt',
  expired: 'Hết hạn',
} as const;
export const sellerVoucherStateLabels = stateLabels;
type VoucherSchedule = { active: boolean; startsAt?: string | null; endsAt?: string | null; quantityLimit?: number; usedCount?: number };

// Older API deployments do not send usedCount. Never interpret missing usage as zero.
export function sellerVoucherRemaining(voucher: Pick<VoucherSchedule, 'quantityLimit' | 'usedCount'>): number | null {
  const { quantityLimit: limit, usedCount: used } = voucher;
  if (limit == null || !Number.isSafeInteger(limit) || limit <= 0 ||
    used == null || !Number.isSafeInteger(used) || used < 0) return null;
  return Math.max(0, limit - used);
}

const time = (date?: string | null) => date ? Date.parse(date) : NaN;

// Identical date boundaries to checkout: startsAt <= now < endsAt.
export function sellerVoucherState(voucher: VoucherSchedule, now: number): keyof typeof stateLabels {
  if (!voucher.active) return 'disabled';
  if (time(voucher.endsAt) <= now) return 'expired';
  if (time(voucher.startsAt) > now) return 'scheduled';
  return sellerVoucherRemaining(voucher) === 0 ? 'exhausted' : 'active';
}
export function nextSellerVoucherBoundary(vouchers: readonly VoucherSchedule[], now: number): number | null {
  let next = Number.POSITIVE_INFINITY;
  for (const voucher of vouchers) {
    const state = sellerVoucherState(voucher, now);
    if (state === 'disabled' || state === 'expired') continue;
    for (const when of [time(voucher.startsAt), time(voucher.endsAt)]) {
      if (when > now && when < next) next = when;
    }
  }
  return Number.isFinite(next) ? next : null;
}
