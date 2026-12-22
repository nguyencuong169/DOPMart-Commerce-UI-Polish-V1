const stateLabels = {
  disabled: 'Đã tắt',
  scheduled: 'Chưa đến ngày',
  active: 'Đang hiệu lực',
  expired: 'Hết hạn',
} as const;
export const sellerVoucherStateLabels = stateLabels;
type VoucherSchedule = { active: boolean; startsAt?: string | null; endsAt?: string | null };

const time = (date?: string | null) => date ? Date.parse(date) : NaN;

// Identical date boundaries to checkout: startsAt <= now < endsAt.
export function sellerVoucherState(voucher: VoucherSchedule, now: number): keyof typeof stateLabels {
  if (!voucher.active) return 'disabled';
  if (time(voucher.endsAt) <= now) return 'expired';
  if (time(voucher.startsAt) > now) return 'scheduled';
  return 'active';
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
