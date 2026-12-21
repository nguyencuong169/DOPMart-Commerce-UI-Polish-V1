const DAY = 86_400_000;
const VIETNAM = 7 * 3_600_000;

export const PARTNER_REVENUE_PERIODS = ['today', 'week', 'month'] as const;
export type PartnerRevenuePeriod = (typeof PARTNER_REVENUE_PERIODS)[number];

export function partnerRevenueRange(period: PartnerRevenuePeriod, now = new Date()) {
  const vnDate = new Date(+now + VIETNAM).toISOString().slice(0, 10);
  const startToday = +new Date(`${vnDate}T00:00:00+07:00`);
  const from = new Date(
    period === 'month' ? `${vnDate.slice(0, 7)}-01T00:00:00+07:00` :
      period === 'week' ? startToday - 6 * DAY : startToday,
  );
  return { from, to: new Date(startToday + DAY) };
}

export function partnerRevenueNet(subtotal: number | null, discount: number | null) {
  return (subtotal ?? 0) - (discount ?? 0);
}
